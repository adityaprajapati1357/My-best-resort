import { pool } from '../config/db.js';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MOBILE_PATTERN = /^[0-9+().\s-]{10,20}$/;

function toCents(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 100) : 0;
}

function fromCents(value) {
  return (value / 100).toFixed(2);
}

function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function createBookingReference(idempotencyKey) {
  return `MBR-${idempotencyKey.replaceAll('-', '').toUpperCase()}`;
}

function toPublicBooking(row) {
  return {
    id: row.id,
    bookingReference: row.booking_reference,
    listingType: row.listing_type_snapshot,
    listingName: row.listing_name_snapshot,
    visitDate: row.visit_date instanceof Date ? row.visit_date.toISOString().slice(0, 10) : String(row.visit_date).slice(0, 10),
    customerName: row.customer_name,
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
    createdAt: row.created_at,
  };
}

function getIsoWeekday(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

export async function createPublicBooking(req, res, next) {
  const body = req.body || {};
  const listingId = String(body.listingId || '').trim();
  const idempotencyKey = String(body.idempotencyKey || '').trim();
  const visitDate = String(body.visitDate || '').trim();
  const customerName = String(body.customerName || '').trim();
  const customerEmail = String(body.customerEmail || '').trim().toLowerCase();
  const customerMobile = String(body.customerMobile || '').trim();
  const customerLocation = String(body.customerLocation || '').trim();
  const adultQuantity = Number(body.adultQuantity);
  const childQuantity = Number(body.childQuantity);
  const pickupDropSelected = body.pickupDropSelected === true;

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
    return res.status(400).json({ success: false, message: 'Invalid booking request token. Refresh the page and try again.' });
  }
  if (!listingId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(listingId)) {
    return res.status(400).json({ success: false, message: 'Please select a valid resort or activity.' });
  }
  if (!isValidDate(visitDate)) {
    return res.status(400).json({ success: false, message: 'Please select a valid visit date.' });
  }
  if (customerName.length < 2 || customerName.length > 100) {
    return res.status(400).json({ success: false, message: 'Full name must be between 2 and 100 characters.' });
  }
  if (!MOBILE_PATTERN.test(customerMobile) || customerMobile.replace(/\D/g, '').length < 10 || customerMobile.replace(/\D/g, '').length > 15) {
    return res.status(400).json({ success: false, message: 'Enter a valid mobile number with 10 to 15 digits.' });
  }
  if (customerEmail && (customerEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail))) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
  }
  if (customerLocation.length > 100) {
    return res.status(400).json({ success: false, message: 'City or location must be 100 characters or fewer.' });
  }
  if (!Number.isInteger(adultQuantity) || !Number.isInteger(childQuantity)
      || adultQuantity < 0 || childQuantity < 0 || adultQuantity > 99 || childQuantity > 99
      || adultQuantity + childQuantity < 1) {
    return res.status(400).json({ success: false, message: 'Select at least one guest. Each guest quantity must be between 0 and 99.' });
  }

  const client = await pool.connect();
  let transactionStarted = false;
  try {
    await client.query('BEGIN');
    transactionStarted = true;

    const bookingReference = createBookingReference(idempotencyKey);
    await client.query('SELECT pg_advisory_xact_lock(71421, hashtext($1))', [bookingReference]);
    const existingBooking = await client.query(
      `SELECT id, booking_reference, listing_type_snapshot, listing_name_snapshot, visit_date,
              customer_name, adult_quantity, child_quantity, adult_unit_price, child_unit_price,
              pickup_drop_selected, pickup_drop_unit_price, ticket_amount, pickup_drop_amount,
              total_amount, advance_amount, pending_amount, currency, status, created_at
       FROM bookings WHERE booking_reference = $1 LIMIT 1`,
      [bookingReference],
    );
    if (existingBooking.rowCount > 0) {
      await client.query('COMMIT');
      transactionStarted = false;
      return res.status(200).json({
        success: true,
        message: 'This booking request was already saved. The original booking reference is shown below.',
        data: toPublicBooking(existingBooking.rows[0]),
      });
    }

    const listingResult = await client.query(
      `SELECT id, listing_type, slug, name, location, category,
              cover_image_url, short_description, additional_info, short_tag,
              advance_per_person, pickup_drop_enabled, pickup_drop_price
       FROM listings
       WHERE id = $1 AND is_published = TRUE
       FOR SHARE`,
      [listingId],
    );
    if (listingResult.rowCount === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ success: false, message: 'This resort or activity is no longer available for booking.' });
    }
    const listing = listingResult.rows[0];

    const dateCheck = await client.query(
      `SELECT ($1::date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date) AS is_past`,
      [visitDate],
    );
    if (dateCheck.rows[0].is_past) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(400).json({ success: false, message: 'Visit date cannot be in the past.' });
    }

    const overrideResult = await client.query(
      `SELECT adult_price, child_price, adult_commission, child_commission
       FROM date_price_overrides
       WHERE listing_id = $1 AND price_date = $2::date
       LIMIT 1`,
      [listingId, visitDate],
    );

    let priceRow = overrideResult.rows[0];
    let priceSource = 'date_override';
    if (!priceRow) {
      const weekdayResult = await client.query(
        `SELECT adult_price, child_price, adult_commission, child_commission
         FROM weekday_prices
         WHERE listing_id = $1 AND weekday_number = $2
         LIMIT 1`,
        [listingId, getIsoWeekday(visitDate)],
      );
      priceRow = weekdayResult.rows[0];
      priceSource = 'weekday';
    }

    if (!priceRow) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(422).json({ success: false, message: 'Pricing is not configured for the selected date. Please contact the resort.' });
    }

    if (pickupDropSelected && !listing.pickup_drop_enabled) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(400).json({ success: false, message: 'Pickup and drop is not available for this listing.' });
    }

    const guestQuantity = adultQuantity + childQuantity;
    const adultUnitCents = toCents(priceRow.adult_price);
    const childUnitCents = toCents(priceRow.child_price);
    const pickupDropUnitCents = listing.pickup_drop_enabled ? toCents(listing.pickup_drop_price) : 0;
    const ticketCents = adultQuantity * adultUnitCents + childQuantity * childUnitCents;
    const pickupDropCents = pickupDropSelected ? guestQuantity * pickupDropUnitCents : 0;
    const totalCents = ticketCents + pickupDropCents;
    const advancePerPersonCents = toCents(listing.advance_per_person);
    const advanceCents = Math.min(totalCents, advancePerPersonCents * guestQuantity);
    const pendingCents = totalCents - advanceCents;

    if (totalCents <= 0 || totalCents > 999999999999) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(422).json({ success: false, message: 'A valid ticket price is not configured for this date.' });
    }

    const listingSnapshot = {
      id: listing.id,
      type: listing.listing_type,
      slug: listing.slug,
      name: listing.name,
      location: listing.location,
      category: listing.category,
      coverImageUrl: listing.cover_image_url,
      shortDescription: listing.short_description,
      additionalInfo: listing.additional_info,
      shortTag: listing.short_tag,
      priceSource,
    };

    const insertResult = await client.query(
      `INSERT INTO bookings (
         booking_reference, listing_id, listing_type_snapshot, listing_name_snapshot,
         visit_date, customer_name, customer_email, customer_mobile, customer_location,
         adult_quantity, child_quantity, adult_unit_price, child_unit_price,
         adult_commission_snapshot, child_commission_snapshot,
         pickup_drop_enabled_snapshot, pickup_drop_selected, pickup_drop_unit_price,
         ticket_amount, pickup_drop_amount, total_amount,
         advance_per_person_snapshot, advance_amount, pending_amount, listing_snapshot
       ) VALUES (
         $1, $2, $3, $4, $5::date, $6, $7, $8, $9,
         $10, $11, $12, $13, $14, $15, $16, $17, $18,
         $19, $20, $21, $22, $23, $24, $25::jsonb
       )
       RETURNING id, booking_reference, listing_type_snapshot, listing_name_snapshot,
                 visit_date, customer_name, adult_quantity, child_quantity,
                 adult_unit_price, child_unit_price, pickup_drop_selected,
                 pickup_drop_unit_price, ticket_amount, pickup_drop_amount,
                 total_amount, advance_amount, pending_amount, currency, status, created_at`,
      [
        bookingReference,
        listing.id,
        listing.listing_type,
        listing.name,
        visitDate,
        customerName,
        customerEmail || null,
        customerMobile,
        customerLocation,
        adultQuantity,
        childQuantity,
        fromCents(adultUnitCents),
        fromCents(childUnitCents),
        fromCents(toCents(priceRow.adult_commission)),
        fromCents(toCents(priceRow.child_commission)),
        listing.pickup_drop_enabled,
        pickupDropSelected,
        fromCents(pickupDropUnitCents),
        fromCents(ticketCents),
        fromCents(pickupDropCents),
        fromCents(totalCents),
        fromCents(advancePerPersonCents),
        fromCents(advanceCents),
        fromCents(pendingCents),
        JSON.stringify(listingSnapshot),
      ],
    );

    await client.query('COMMIT');
    transactionStarted = false;

    const row = insertResult.rows[0];
    return res.status(201).json({
      success: true,
      message: 'Booking request saved. Advance payment is pending; the booking is not confirmed yet.',
      data: toPublicBooking(row),
    });
  } catch (error) {
    if (transactionStarted) await client.query('ROLLBACK').catch(() => {});
    return next(error);
  } finally {
    client.release();
  }
}
