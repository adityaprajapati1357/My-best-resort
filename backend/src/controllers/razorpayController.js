import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { pool } from '../config/db.js';

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function getRazorpayClient() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw httpError(503, 'Razorpay is not configured. Add the test API credentials to backend/.env.');
  }
  return {
    keyId,
    client: new Razorpay({ key_id: keyId, key_secret: keySecret }),
  };
}

function toPaise(amount) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) return 0;
  return Math.round(numericAmount * 100);
}

function safeHexEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  if (!/^[a-f0-9]{64}$/i.test(left) || !/^[a-f0-9]{64}$/i.test(right)) return false;
  const leftBuffer = Buffer.from(left, 'hex');
  const rightBuffer = Buffer.from(right, 'hex');
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function verifyCheckoutSignature(orderId, paymentId, signature, secret) {
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return safeHexEqual(expected, signature);
}

function paymentResponseSnapshot(payment) {
  return {
    id: payment.id,
    order_id: payment.order_id,
    amount: payment.amount,
    currency: payment.currency,
    status: payment.status,
    method: payment.method || null,
    captured: Boolean(payment.captured),
    created_at: payment.created_at || null,
  };
}

async function ensureBookingTicket(db, bookingId) {
  const result = await db.query(
    `INSERT INTO booking_tickets (booking_id) VALUES ($1)
     ON CONFLICT (booking_id) DO UPDATE SET booking_id = EXCLUDED.booking_id
     RETURNING ticket_code, issued_at`, [bookingId],
  );
  return result.rows[0];
}

export async function createRazorpayOrder(req, res, next) {
  const bookingReference = String(req.params.bookingReference || '').trim().toUpperCase();
  if (!/^MBR-[A-F0-9]{32}$/.test(bookingReference)) {
    return res.status(400).json({ success: false, message: 'Invalid booking reference.' });
  }

  let gateway;
  try {
    gateway = getRazorpayClient();
  } catch (error) {
    return next(error);
  }

  const db = await pool.connect();
  let transactionStarted = false;
  try {
    await db.query('BEGIN');
    transactionStarted = true;

    const bookingResult = await db.query(
      `SELECT id, booking_reference, customer_name, customer_email, customer_mobile,
              listing_name_snapshot, advance_amount, currency, status
       FROM bookings WHERE booking_reference = $1 FOR UPDATE`,
      [bookingReference],
    );
    if (bookingResult.rowCount === 0) {
      await db.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    const booking = bookingResult.rows[0];
    if (booking.status !== 'pending_payment') {
      await db.query('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({ success: false, message: `This booking is ${booking.status.replaceAll('_', ' ')} and cannot accept an advance payment.` });
    }

    const amountPaise = toPaise(booking.advance_amount);
    if (!amountPaise) {
      await db.query('ROLLBACK');
      transactionStarted = false;
      return res.status(422).json({ success: false, message: 'No advance amount is due for this booking.' });
    }

    const previousPaymentResult = await db.query(
      `SELECT provider_order_id, amount, currency, status
       FROM payments
       WHERE booking_id = $1 AND provider = 'razorpay'
       ORDER BY created_at DESC LIMIT 1`,
      [booking.id],
    );
    const previousPayment = previousPaymentResult.rows[0];

    if (previousPayment?.status === 'captured') {
      await db.query('UPDATE bookings SET status = CASE WHEN status = \'pending_payment\' THEN \'confirmed\' ELSE status END WHERE id = $1', [booking.id]);
      await db.query('COMMIT');
      transactionStarted = false;
      return res.status(409).json({ success: false, message: 'The advance payment for this booking has already been captured.' });
    }

    if (previousPayment?.status === 'authorized') {
      await db.query('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({ success: false, message: 'Payment is authorized and awaiting capture. Please do not pay again; contact the resort if this status does not update.' });
    }

    if (previousPayment?.status === 'created' && previousPayment.provider_order_id) {
      await db.query('COMMIT');
      transactionStarted = false;
      return res.status(200).json({
        success: true,
        data: {
          keyId: gateway.keyId,
          orderId: previousPayment.provider_order_id,
          amount: amountPaise,
          currency: booking.currency || 'INR',
          bookingReference: booking.booking_reference,
          customer: { name: booking.customer_name, email: booking.customer_email || '', contact: booking.customer_mobile },
        },
      });
    }

    let order;
    try {
      order = await gateway.client.orders.create({
        amount: amountPaise,
        currency: booking.currency || 'INR',
        receipt: booking.booking_reference,
        notes: {
          booking_reference: booking.booking_reference,
          booking_id: booking.id,
          listing: String(booking.listing_name_snapshot || '').slice(0, 200),
        },
      });
    } catch (gatewayError) {
      console.error('Razorpay order creation failed:', gatewayError?.error?.description || gatewayError.message);
      throw httpError(502, 'Razorpay could not create the payment order. Please try again.');
    }

    await db.query(
      `INSERT INTO payments (booking_id, provider, provider_order_id, amount, currency, status, provider_response)
       VALUES ($1, 'razorpay', $2, $3, $4, 'created', $5::jsonb)`,
      [booking.id, order.id, (amountPaise / 100).toFixed(2), booking.currency || 'INR', JSON.stringify({ id: order.id, amount: order.amount, currency: order.currency, status: order.status })],
    );

    await db.query('COMMIT');
    transactionStarted = false;
    return res.status(201).json({
      success: true,
      data: {
        keyId: gateway.keyId,
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        bookingReference: booking.booking_reference,
        customer: { name: booking.customer_name, email: booking.customer_email || '', contact: booking.customer_mobile },
      },
    });
  } catch (error) {
    if (transactionStarted) await db.query('ROLLBACK').catch(() => {});
    return next(error);
  } finally {
    db.release();
  }
}

export async function verifyRazorpayPayment(req, res, next) {
  const bookingReference = String(req.params.bookingReference || '').trim().toUpperCase();
  const orderIdFromClient = String(req.body?.razorpay_order_id || '').trim();
  const paymentId = String(req.body?.razorpay_payment_id || '').trim();
  const signature = String(req.body?.razorpay_signature || '').trim();

  if (!/^MBR-[A-F0-9]{32}$/.test(bookingReference) || !orderIdFromClient || !paymentId || !/^[a-f0-9]{64}$/i.test(signature)) {
    return res.status(400).json({ success: false, message: 'Invalid Razorpay payment response.' });
  }

  let gateway;
  try {
    gateway = getRazorpayClient();
  } catch (error) {
    return next(error);
  }

  try {
    const existingResult = await pool.query(
      `SELECT p.id, p.booking_id, p.provider_order_id, p.amount, p.currency, p.status,
              b.booking_reference, b.status AS booking_status
       FROM payments p JOIN bookings b ON b.id = p.booking_id
       WHERE p.provider = 'razorpay' AND p.provider_order_id = $1 AND b.booking_reference = $2
       LIMIT 1`,
      [orderIdFromClient, bookingReference],
    );
    if (existingResult.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Payment order not found for this booking.' });
    }
    const existing = existingResult.rows[0];

    if (!verifyCheckoutSignature(existing.provider_order_id, paymentId, signature, process.env.RAZORPAY_KEY_SECRET || '')) {
      return res.status(400).json({ success: false, message: 'Payment signature verification failed. The booking has not been confirmed.' });
    }

    let paymentDetails;
    try {
      paymentDetails = await gateway.client.payments.fetch(paymentId);
    } catch (gatewayError) {
      console.error('Razorpay payment fetch failed:', gatewayError?.error?.description || gatewayError.message);
      throw httpError(502, 'Could not verify payment status with Razorpay. Please retry verification. Do not make another payment yet.');
    }

    if (paymentDetails.order_id !== existing.provider_order_id
        || Number(paymentDetails.amount) !== toPaise(existing.amount)
        || String(paymentDetails.currency).toUpperCase() !== String(existing.currency).trim().toUpperCase()) {
      return res.status(400).json({ success: false, message: 'Payment details do not match the saved booking order.' });
    }

    const allowedStatuses = new Set(['captured', 'authorized', 'failed']);
    if (!allowedStatuses.has(paymentDetails.status)) {
      return res.status(409).json({ success: false, message: `Razorpay reports payment status: ${paymentDetails.status}. The booking has not been confirmed.` });
    }

    const db = await pool.connect();
    let transactionStarted = false;
    try {
      await db.query('BEGIN');
      transactionStarted = true;
      const lockedPayment = await db.query(
        `SELECT id, booking_id, status FROM payments WHERE id = $1 FOR UPDATE`,
        [existing.id],
      );
      if (lockedPayment.rowCount === 0) throw httpError(404, 'Payment record not found.');

      const currentStatus = lockedPayment.rows[0].status;
      const paymentStatus = currentStatus === 'captured' ? 'captured' : paymentDetails.status;
      await db.query(
        `UPDATE payments
         SET provider_payment_id = $1,
             provider_signature = $2,
             status = $3,
             payment_method = $4,
             provider_response = $5::jsonb,
             updated_at = NOW()
         WHERE id = $6`,
        [paymentId, signature, paymentStatus, paymentDetails.method || null, JSON.stringify(paymentResponseSnapshot(paymentDetails)), existing.id],
      );

      let bookingStatus = existing.booking_status;
      if (paymentStatus === 'captured' && bookingStatus === 'pending_payment') {
        await db.query(
          `UPDATE bookings SET status = 'confirmed', updated_at = NOW()
           WHERE id = $1 AND status = 'pending_payment'`,
          [existing.booking_id],
        );
      }
      let ticket = null;
      if (paymentStatus === 'captured' && bookingStatus !== 'cancelled') ticket = await ensureBookingTicket(db, existing.booking_id);
      const finalBookingResult = await db.query('SELECT status FROM bookings WHERE id = $1', [existing.booking_id]);
      if (finalBookingResult.rowCount) bookingStatus = finalBookingResult.rows[0].status;

      await db.query('COMMIT');
      transactionStarted = false;
      return res.status(200).json({
        success: true,
        message: paymentStatus === 'captured' && bookingStatus === 'cancelled'
          ? 'Payment was captured, but this booking is cancelled. Contact the resort immediately to arrange the next steps.'
          : paymentStatus === 'captured'
            ? 'Payment verified successfully. Booking confirmed.'
            : paymentStatus === 'authorized'
              ? 'Payment is authorized but not yet captured. The booking remains pending until capture is confirmed.'
              : 'Razorpay reports that this payment failed. You can retry the advance payment.',
        data: { paymentStatus, bookingStatus, paymentId, ticketReady: Boolean(ticket) },
      });
    } catch (error) {
      if (transactionStarted) await db.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      db.release();
    }
  } catch (error) {
    return next(error);
  }
}

export async function razorpayWebhook(req, res) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const signature = String(req.get('x-razorpay-signature') || '');
  if (!webhookSecret) {
    return res.status(503).json({ success: false, message: 'Razorpay webhook secret is not configured.' });
  }
  if (!Buffer.isBuffer(req.body)) {
    return res.status(400).json({ success: false, message: 'Invalid webhook body.' });
  }

  const expected = crypto.createHmac('sha256', webhookSecret).update(req.body).digest('hex');
  if (!safeHexEqual(expected, signature)) {
    return res.status(400).json({ success: false, message: 'Invalid webhook signature.' });
  }

  let eventPayload;
  try {
    eventPayload = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid webhook JSON.' });
  }

  const event = eventPayload?.event;
  const payment = eventPayload?.payload?.payment?.entity;
  if (!['payment.captured', 'payment.failed'].includes(event) || !payment?.order_id || !payment?.id) {
    return res.status(200).json({ success: true, message: 'Webhook event ignored.' });
  }

  const db = await pool.connect();
  let transactionStarted = false;
  try {
    await db.query('BEGIN');
    transactionStarted = true;
    const result = await db.query(
      `SELECT id, booking_id, status FROM payments
       WHERE provider = 'razorpay' AND provider_order_id = $1
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [payment.order_id],
    );
    if (result.rowCount === 0) {
      await db.query('COMMIT');
      transactionStarted = false;
      return res.status(200).json({ success: true, message: 'No matching payment order; event acknowledged.' });
    }

    const paymentRow = result.rows[0];
    const nextStatus = event === 'payment.captured' ? 'captured' : 'failed';
    if (paymentRow.status !== 'captured' || nextStatus === 'captured') {
      await db.query(
        `UPDATE payments SET provider_payment_id = $1, status = $2,
          payment_method = $3, provider_response = $4::jsonb, updated_at = NOW()
         WHERE id = $5`,
        [payment.id, nextStatus, payment.method || null, JSON.stringify(paymentResponseSnapshot(payment)), paymentRow.id],
      );
    }

    if (nextStatus === 'captured') {
      await db.query(
        `UPDATE bookings SET status = 'confirmed', updated_at = NOW()
         WHERE id = $1 AND status = 'pending_payment'`,
        [paymentRow.booking_id],
      );
      const bookingState = await db.query('SELECT status FROM bookings WHERE id=$1',[paymentRow.booking_id]);
      if (bookingState.rows[0]?.status !== 'cancelled') await ensureBookingTicket(db, paymentRow.booking_id);
    }

    await db.query('COMMIT');
    transactionStarted = false;
    return res.status(200).json({ success: true, message: 'Webhook processed.' });
  } catch (error) {
    if (transactionStarted) await db.query('ROLLBACK').catch(() => {});
    console.error('Razorpay webhook processing failed:', error.message);
    return res.status(500).json({ success: false, message: 'Webhook processing failed.' });
  } finally {
    db.release();
  }
}
