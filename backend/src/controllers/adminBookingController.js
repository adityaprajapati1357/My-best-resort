import { pool } from '../config/db.js';

const ALLOWED_FILTER_STATUSES = new Set([
  'pending_payment', 'confirmed', 'payment_failed', 'cancelled', 'completed', 'refunded',
]);

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const STATUS_TRANSITIONS = {
  pending_payment: new Set(['confirmed', 'cancelled']),
  payment_failed: new Set(['confirmed', 'cancelled']),
  confirmed: new Set(['completed', 'cancelled']),
  completed: new Set(),
  cancelled: new Set(),
  refunded: new Set(),
};

function dateOnly(value) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function mapBooking(row) {
  return {
    id: row.id,
    bookingReference: row.booking_reference,
    listingName: row.listing_name_snapshot,
    listingType: row.listing_type_snapshot,
    visitDate: dateOnly(row.visit_date),
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerMobile: row.customer_mobile,
    customerLocation: row.customer_location,
    adultQuantity: row.adult_quantity,
    childQuantity: row.child_quantity,
    adultUnitPrice: Number(row.adult_unit_price),
    childUnitPrice: Number(row.child_unit_price),
    pickupDropSelected: row.pickup_drop_selected,
    pickupDropUnitPrice: Number(row.pickup_drop_unit_price),
    ticketAmount: Number(row.ticket_amount),
    pickupDropAmount: Number(row.pickup_drop_amount),
    totalAmount: Number(row.total_amount),
    advanceAmount: Number(row.advance_amount),
    pendingAmount: Number(row.pending_amount),
    currency: row.currency,
    status: row.status,
    latestPaymentStatus: row.latest_payment_status || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getAdminBookings(req, res, next) {
  try {
    const page = Math.max(1, Math.min(100000, Number.parseInt(req.query.page, 10) || 1));
    const limit = Math.max(1, Math.min(100, Number.parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;
    const status = String(req.query.status || '').trim();
    const search = String(req.query.search || '').trim().slice(0, 100);

    if (status && !ALLOWED_FILTER_STATUSES.has(status)) {
      return res.status(400).json({ success: false, message: 'Invalid booking status filter.' });
    }

    const statusParam = status || null;
    const searchParam = search || null;
    const whereSql = `WHERE ($1::text IS NULL OR b.status = $1)
      AND ($2::text IS NULL OR (
        b.booking_reference ILIKE '%' || $2 || '%'
        OR b.customer_name ILIKE '%' || $2 || '%'
        OR b.customer_mobile ILIKE '%' || $2 || '%'
        OR COALESCE(b.customer_email, '') ILIKE '%' || $2 || '%'
        OR b.listing_name_snapshot ILIKE '%' || $2 || '%'
      ))`;

    const [rowsResult, countResult] = await Promise.all([
      pool.query(
        `SELECT b.*,
          (SELECT p.status FROM payments p WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1) AS latest_payment_status
         FROM bookings b
         ${whereSql}
         ORDER BY b.created_at DESC
         LIMIT $3 OFFSET $4`,
        [statusParam, searchParam, limit, offset],
      ),
      pool.query(`SELECT COUNT(*)::int AS total FROM bookings b ${whereSql}`, [statusParam, searchParam]),
    ]);

    const total = countResult.rows[0].total;
    return res.status(200).json({
      success: true,
      data: rowsResult.rows.map(mapBooking),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAdminBookingById(req, res, next) {
  if (!UUID_PATTERN.test(String(req.params.id || ''))) {
    return res.status(400).json({ success: false, message: 'Invalid booking ID.' });
  }
  try {
    const result = await pool.query(
      `SELECT b.*,
        (SELECT p.status FROM payments p WHERE p.booking_id = b.id ORDER BY p.created_at DESC LIMIT 1) AS latest_payment_status
       FROM bookings b WHERE b.id = $1 LIMIT 1`,
      [req.params.id],
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    const paymentResult = await pool.query(
      `SELECT id, provider, provider_order_id, provider_payment_id, amount,
              currency, status, payment_method, created_at, updated_at
       FROM payments WHERE booking_id = $1 ORDER BY created_at DESC`,
      [req.params.id],
    );

    return res.status(200).json({
      success: true,
      data: {
        ...mapBooking(result.rows[0]),
        listingSnapshot: result.rows[0].listing_snapshot,
        payments: paymentResult.rows.map((payment) => ({
          id: payment.id,
          provider: payment.provider,
          orderId: payment.provider_order_id,
          paymentId: payment.provider_payment_id,
          amount: Number(payment.amount),
          currency: payment.currency,
          status: payment.status,
          paymentMethod: payment.payment_method,
          createdAt: payment.created_at,
          updatedAt: payment.updated_at,
        })),
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateAdminBookingStatus(req, res, next) {
  if (!UUID_PATTERN.test(String(req.params.id || ''))) {
    return res.status(400).json({ success: false, message: 'Invalid booking ID.' });
  }
  try {
    const nextStatus = String(req.body?.status || '').trim();
    if (!['confirmed', 'cancelled', 'completed'].includes(nextStatus)) {
      return res.status(400).json({ success: false, message: 'Choose a supported booking action.' });
    }

    const currentResult = await pool.query(
      'SELECT id, status FROM bookings WHERE id = $1 LIMIT 1',
      [req.params.id],
    );
    if (currentResult.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    const currentStatus = currentResult.rows[0].status;
    if (!STATUS_TRANSITIONS[currentStatus]?.has(nextStatus)) {
      return res.status(409).json({
        success: false,
        message: `A booking cannot move from ${currentStatus.replaceAll('_', ' ')} to ${nextStatus.replaceAll('_', ' ')}.`,
      });
    }

    const updateResult = await pool.query(
      `UPDATE bookings SET status = $1, updated_at = NOW()
       WHERE id = $2 AND status = $3
       RETURNING id, booking_reference, status, updated_at`,
      [nextStatus, req.params.id, currentStatus],
    );

    if (updateResult.rowCount === 0) {
      return res.status(409).json({ success: false, message: 'This booking was updated by another admin. Refresh and try again.' });
    }

    return res.status(200).json({
      success: true,
      message: `Booking ${updateResult.rows[0].booking_reference} updated to ${nextStatus.replaceAll('_', ' ')}.`,
      data: {
        id: updateResult.rows[0].id,
        bookingReference: updateResult.rows[0].booking_reference,
        status: updateResult.rows[0].status,
        updatedAt: updateResult.rows[0].updated_at,
      },
    });
  } catch (error) {
    return next(error);
  }
}
