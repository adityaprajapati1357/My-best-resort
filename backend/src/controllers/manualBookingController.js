import { randomUUID } from 'node:crypto';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { pool } from '../config/db.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MOBILE_RE = /^[0-9+().\s-]{10,20}$/;
const cents = (value) => Math.round(Number(value || 0) * 100);
const amount = (value) => (value / 100).toFixed(2);
const isoWeekday = (date) => {
  const [y, m, d] = date.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 ? 7 : day;
};
const validDate = (value) => {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const makeReference = () => `MBR-M-${randomUUID().replaceAll('-', '').slice(0, 24).toUpperCase()}`;
const currency = (value) => `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number(value || 0))}`;

export async function getManualBookings(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT id, booking_reference, listing_type_snapshot, listing_name_snapshot,
              visit_date::text AS visit_date, customer_name, customer_mobile,
              adult_quantity, child_quantity, room_name, room_price,
              package_name, total_amount, advance_amount, balance_amount,
              status, pickup_drop_selected, created_at
       FROM manual_bookings ORDER BY created_at DESC LIMIT 200`
    );
    return res.json({ success: true, data: result.rows });
  } catch (error) { return next(error); }
}

export async function createManualBooking(req, res, next) {
  const body = req.body || {};
  const listingId = String(body.listingId || '').trim();
  const visitDate = String(body.visitDate || '').trim();
  const customerName = String(body.customerName || '').trim();
  const customerMobile = String(body.customerMobile || '').trim();
  const adults = Number(body.adultQuantity);
  const children = Number(body.childQuantity || 0);
  const roomName = String(body.roomName || '').trim();
  const roomPrice = Number(body.roomPrice || 0);
  const packageName = String(body.packageName || '').trim();
  const isCouplePackage = packageName === 'Couple Package';
  const manualTotal = Number(body.manualTotalAmount);
  const pickupSelected = body.pickupDropSelected === true;
  const advance = Number(body.advanceAmount);

  if (!/^[0-9a-f-]{36}$/i.test(listingId)) return res.status(400).json({ success: false, message: 'Select a valid resort or activity.' });
  if (!validDate(visitDate)) return res.status(400).json({ success: false, message: 'Select a valid visit date.' });
  if (customerName.length < 2 || customerName.length > 100) return res.status(400).json({ success: false, message: 'Customer name must be 2–100 characters.' });
  if (!MOBILE_RE.test(customerMobile) || customerMobile.replace(/\D/g, '').length < 10) return res.status(400).json({ success: false, message: 'Enter a valid mobile number.' });
  if (!Number.isInteger(adults) || !Number.isInteger(children) || adults < 0 || children < 0 || adults + children < 1 || adults + children > 99) return res.status(400).json({ success: false, message: 'Enter valid guest quantities.' });
  if (isCouplePackage) { if (!Number.isFinite(manualTotal) || manualTotal <= 0 || roomName.length < 2 || roomName.length > 100 || roomPrice !== 0) return res.status(400).json({ success: false, message: 'For Couple Package, enter the room category and complete package price. Room price is included and must not be entered separately.' }); }
  else if (roomName.length > 100 || !Number.isFinite(roomPrice) || roomPrice < 0 || (roomName && roomPrice <= 0) || (!roomName && roomPrice > 0)) return res.status(400).json({ success: false, message: 'Enter both a room name and a valid total room price, or leave both empty.' });
  if (packageName.length > 100) return res.status(400).json({ success: false, message: 'Package name must be 100 characters or fewer.' });
  if (!Number.isFinite(advance) || advance < 0) return res.status(400).json({ success: false, message: 'Enter a valid advance amount.' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const listingResult = await client.query(
      `SELECT id, listing_type, name, slug, location, category, cover_image_url,
              short_description, short_tag, pickup_drop_enabled, pickup_drop_price
       FROM listings WHERE id = $1 FOR SHARE`, [listingId]
    );
    if (!listingResult.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, message: 'Selected resort or activity was not found.' }); }
    const listing = listingResult.rows[0];

    const dateCheck = await client.query(`SELECT ($1::date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date) AS is_past`, [visitDate]);
    if (dateCheck.rows[0].is_past) { await client.query('ROLLBACK'); return res.status(400).json({ success: false, message: 'Visit date cannot be in the past.' }); }

    let price = null;
    if (!isCouplePackage) {
      price = (await client.query(
        `SELECT adult_price, child_price FROM date_price_overrides WHERE listing_id=$1 AND price_date=$2::date LIMIT 1`, [listingId, visitDate]
      )).rows[0];
      if (!price) price = (await client.query(
        `SELECT adult_price, child_price FROM weekday_prices WHERE listing_id=$1 AND weekday_number=$2 LIMIT 1`, [listingId, isoWeekday(visitDate)]
      )).rows[0];
      if (!price) { await client.query('ROLLBACK'); return res.status(422).json({ success: false, message: 'No configured price exists for this destination and date.' }); }
      if (pickupSelected && !listing.pickup_drop_enabled) { await client.query('ROLLBACK'); return res.status(400).json({ success: false, message: 'Pickup & drop is not enabled for this listing.' }); }
    }

    const ticketAmount = isCouplePackage ? cents(manualTotal) : adults * cents(price.adult_price) + children * cents(price.child_price);
    // Couple package price is entered as one complete amount by the owner; pickup/drop is a flag only.
    const pickupAmount = !isCouplePackage && pickupSelected ? (adults + children) * cents(listing.pickup_drop_price) : 0;
    const roomCents = isCouplePackage ? 0 : cents(roomPrice);
    const totalCents = isCouplePackage ? cents(manualTotal) : ticketAmount + pickupAmount + roomCents;
    if (totalCents <= 0 || totalCents > 999999999999) { await client.query('ROLLBACK'); return res.status(422).json({ success: false, message: 'Calculated booking total is invalid.' }); }
    const advanceCents = cents(advance);
    if (advanceCents > totalCents) { await client.query('ROLLBACK'); return res.status(400).json({ success: false, message: 'Advance cannot exceed the total amount.' }); }
    const balanceCents = totalCents - advanceCents;
    const reference = makeReference();
    const snapshot = { id: listing.id, type: listing.listing_type, name: listing.name, slug: listing.slug, location: listing.location, category: listing.category, coverImageUrl: listing.cover_image_url };
    const inserted = await client.query(
      `INSERT INTO manual_bookings (
        booking_reference, listing_id, listing_type_snapshot, listing_name_snapshot,
        visit_date, customer_name, customer_mobile, adult_quantity, child_quantity,
        adult_unit_price, child_unit_price, ticket_amount, pickup_drop_selected,
        pickup_drop_unit_price, pickup_drop_amount, room_name, room_price,
        package_name, total_amount, advance_amount, balance_amount, currency,
        status, listing_snapshot, created_by
      ) VALUES (
        $1,$2,$3,$4,$5::date,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,'INR','confirmed',$22::jsonb,$23
      ) RETURNING id, booking_reference`,
      [reference, listing.id, listing.listing_type, listing.name, visitDate, customerName, customerMobile, adults, children,
       amount(isCouplePackage ? 0 : cents(price.adult_price)), amount(isCouplePackage ? 0 : cents(price.child_price)), amount(ticketAmount), pickupSelected,
       amount(isCouplePackage ? 0 : cents(listing.pickup_drop_price)), amount(pickupAmount), roomName || null, amount(roomCents), packageName || null,
       amount(totalCents), amount(advanceCents), amount(balanceCents), JSON.stringify(snapshot), req.admin.id]
    );
    const booking = inserted.rows[0];
    const ticket = await client.query(
      `INSERT INTO manual_booking_tickets (manual_booking_id) VALUES ($1) RETURNING ticket_code, issued_at`, [booking.id]
    );
    await client.query('COMMIT');
    return res.status(201).json({ success: true, message: 'Manual booking created.', data: { ...booking, ticketCode: ticket.rows[0].ticket_code } });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return next(error);
  } finally { client.release(); }
}

export async function downloadManualTicket(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT b.*, b.visit_date::text AS visit_date_text, t.ticket_code, t.issued_at
       FROM manual_bookings b JOIN manual_booking_tickets t ON t.manual_booking_id=b.id
       WHERE b.id=$1 LIMIT 1`, [req.params.id]
    );
    if (!result.rowCount) return res.status(404).json({ success: false, message: 'Manual ticket not found.' });
    const row = result.rows[0];
    const date = new Date(`${row.visit_date_text}T12:00:00Z`);
    const visitDate = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
    const publicBase = (process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/+$/, '');
    const qr = await QRCode.toBuffer(`${publicBase}/api/manual-tickets/verify/${row.ticket_code}`, { errorCorrectionLevel: 'H', margin: 1, width: 300 });
    const doc = new PDFDocument({ size: 'A5', layout: 'landscape', margin: 28, bufferPages: false });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="MyBestResort-Manual-${row.booking_reference}.pdf"`);
    doc.on('error', (error) => { if (!res.headersSent) next(error); else res.destroy(error); });
    doc.pipe(res);

    const W = doc.page.width;
    const H = doc.page.height;
    const left = 31;
    const contentW = W - 62;
    const isCouple = String(row.package_name || '').toLowerCase().includes('couple');
    const hasRoom = Boolean(row.room_name);

    // Single-page A5 landscape ticket. All content is positioned explicitly to
    // avoid PDFKit's automatic overflow creating a mostly blank second page.
    doc.rect(0, 0, W, H).fill('#FFFFFF');
    doc.rect(0, 0, W, 83).fill('#123D30');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(22).text('mybestresort', 30, 17, { lineBreak: false });
    doc.fillColor('#D7F36B').fontSize(10).text('Dil ke suno, MyBestResort chuno.', 31, 47, { lineBreak: false });
    doc.fillColor('#D7E9DE').font('Helvetica').fontSize(7).text('OWNER-ISSUED MANUAL BOOKING TICKET', 31, 63, { lineBreak: false });
    doc.roundedRect(W - 151, 24, 119, 27, 13).fill('#D7F36B');
    doc.fillColor('#123D30').font('Helvetica-Bold').fontSize(9).text('MANUAL BOOKING', W - 151, 33, { width: 119, align: 'center', lineBreak: false });

    doc.fillColor('#123D30').font('Helvetica-Bold').fontSize(17).text(row.listing_name_snapshot, left, 97, { width: W - 190, lineBreak: false, ellipsis: true });
    doc.fillColor('#68776D').font('Helvetica').fontSize(8).text(`${String(row.listing_type_snapshot).toUpperCase()}  |  ${row.package_name ? row.package_name.toUpperCase() : 'STANDARD BOOKING'}`, left, 120, { lineBreak: false });
    doc.image(qr, W - 133, 91, { fit: [96, 96] });

    const fields = [
      ['VISIT DATE', visitDate, 31, 155],
      ['CUSTOMER', row.customer_name, 205, 155],
      ['GUESTS', `${row.adult_quantity} Adults, ${row.child_quantity} Children`, 375, 155],
    ];
    fields.forEach(([label, value, x, y]) => {
      doc.fillColor('#829087').font('Helvetica-Bold').fontSize(7).text(label, x, y, { lineBreak: false });
      doc.fillColor('#183F31').font('Helvetica-Bold').fontSize(9).text(String(value), x, y + 13, { width: 155, ellipsis: true, lineBreak: false });
    });

    let sectionY = 198;
    if (hasRoom) {
      doc.roundedRect(left, 190, contentW, 43, 7).fill('#EAF3E7');
      doc.fillColor('#26734D').font('Helvetica-Bold').fontSize(7).text(isCouple ? 'ROOM INCLUDED' : 'ROOM DETAILS', 41, 198, { lineBreak: false });
      doc.fillColor('#183F31').font('Helvetica-Bold').fontSize(11).text(row.room_name, 41, 211, { width: contentW - 20, ellipsis: true, lineBreak: false });
      if (!isCouple) {
        doc.fillColor('#26734D').font('Helvetica-Bold').fontSize(11).text(currency(row.room_price), W - 150, 207, { width: 105, align: 'right', lineBreak: false });
      } else {
        doc.fillColor('#52665A').font('Helvetica').fontSize(7).text('Included in couple package · no separate room charge', 41, 224, { width: contentW - 20, lineBreak: false });
      }
      sectionY = 243;
    }

    if (row.pickup_drop_selected) {
      const serviceY = sectionY;
      doc.roundedRect(left, serviceY, contentW, 22, 6).fill('#EEF6FF');
      doc.fillColor('#245A86').font('Helvetica-Bold').fontSize(8).text('PICKUP & DROP INCLUDED', left + 10, serviceY + 7, { lineBreak: false });
      sectionY += 31;
    }

    doc.fillColor('#123D30').font('Helvetica-Bold').fontSize(9).text('PAYMENT SUMMARY', left, sectionY, { lineBreak: false });
    const cardY = sectionY + 15;
    const cardW = (contentW - 20) / 3;
    const cards = [
      ['TOTAL', row.total_amount, '#F1F6EE', '#183F31'],
      ['ADVANCE PAID', row.advance_amount, '#E6F4E9', '#167447'],
      ['BALANCE DUE', row.balance_amount, '#FFF2D9', '#9A5B00'],
    ];
    cards.forEach(([label, value, bg, color], i) => {
      const x = left + i * (cardW + 10);
      doc.roundedRect(x, cardY, cardW, 42, 7).fill(bg);
      doc.fillColor(color).font('Helvetica-Bold').fontSize(7).text(label, x + 9, cardY + 8, { lineBreak: false });
      doc.fontSize(13).text(currency(value), x + 9, cardY + 21, { width: cardW - 18, lineBreak: false, ellipsis: true });
    });

    const instructions = ['The advance booking amount paid is non-refundable.'];
    if (isCouple) instructions.push('For couple packages, valid government-issued photo ID is mandatory for both guests at entry.');
    if (row.pickup_drop_selected) instructions.push('For pickup and drop service, contact our team using the phone number provided on our website.');
    const instructionY = cardY + 51;
    const instructionH = 25 + instructions.length * 9;
    doc.roundedRect(left, instructionY, contentW, instructionH, 6).fill('#F1F6EE');
    doc.fillColor('#174532').font('Helvetica-Bold').fontSize(7).text('IMPORTANT INSTRUCTIONS', left + 9, instructionY + 6, { lineBreak: false });
    doc.fillColor('#405A4A').font('Helvetica').fontSize(5.8);
    instructions.forEach((line, index) => {
      doc.text(`${index + 1}. ${line}`, left + 9, instructionY + 16 + index * 8, {
        width: contentW - 18, lineBreak: false, ellipsis: true,
      });
    });

    // Keep footer comfortably inside the page; the old H-12 position caused
    // PDFKit to flow the footer onto a second, nearly blank page.
    doc.fillColor('#68776D').font('Helvetica').fontSize(5.8).text(
      `Booking reference: ${row.booking_reference}  |  Present this ticket at the entry counter.`,
      left, H - 24, { width: contentW, lineBreak: false, ellipsis: true }
    );
    doc.end();
  } catch (error) { return next(error); }
}

export async function verifyManualTicket(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT t.ticket_code, t.issued_at, b.booking_reference, b.listing_name_snapshot,
              b.visit_date::text AS visit_date, b.customer_name, b.status
       FROM manual_booking_tickets t JOIN manual_bookings b ON b.id=t.manual_booking_id
       WHERE t.ticket_code=$1 LIMIT 1`, [req.params.ticketCode]
    );
    if (!result.rowCount) return res.status(404).json({ success: false, valid: false, message: 'Manual ticket not found.' });
    const row = result.rows[0];
    return res.json({ success: true, valid: row.status === 'confirmed', ticketType: 'manual', bookingReference: row.booking_reference, destination: row.listing_name_snapshot, visitDate: row.visit_date });
  } catch (error) { return next(error); }
}
