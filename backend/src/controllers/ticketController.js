
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { pool } from '../config/db.js';

const money = (value, currency = 'INR') => {
  const amount = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0
  }).format(Number(value || 0));

  return currency === 'INR'
    ? `Rs. ${amount}`
    : `${currency} ${amount}`;
};

const dateLabel = (value) => {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    throw new Error(`Invalid visit date: ${value}`);
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: ${value}`);
  }

  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date);
};

const isCouplePackage = (row) => {
  let snapshot = row.listing_snapshot || {};

  if (typeof snapshot === 'string') {
    try {
      snapshot = JSON.parse(snapshot);
    } catch {
      snapshot = {};
    }
  }

  const searchable = [
    row.listing_name_snapshot,
    snapshot.category,
    snapshot.shortTag,
    snapshot.shortDescription,
    snapshot.name
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return /\bcouple\b/.test(searchable);
};

export async function downloadBookingTicket(req, res, next) {
  const reference = String(
    req.params.bookingReference || ''
  ).trim().toUpperCase();

  if (!/^MBR-[A-F0-9]{32}$/.test(reference)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid booking reference.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT
          b.*,
          b.visit_date::text AS visit_date_text,
          t.ticket_code,
          t.issued_at,
          t.checked_in_at,
          EXISTS (
            SELECT 1
            FROM payments p
            WHERE p.booking_id = b.id
              AND p.provider = 'razorpay'
              AND p.status = 'captured'
          ) AS advance_captured
       FROM bookings b
       JOIN booking_tickets t ON t.booking_id = b.id
       WHERE b.booking_reference = $1
       LIMIT 1`,
      [reference]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        message: 'Ticket is not available yet.'
      });
    }

    const row = result.rows[0];

    if (!row.advance_captured || row.status !== 'confirmed') {
      return res.status(403).json({
        success: false,
        message: 'Verified payment and confirmed booking are required.'
      });
    }

    // Prepare all data before sending the PDF response.
    const visitDate = dateLabel(row.visit_date_text);

    const issuedAt = new Date(row.issued_at);

    if (Number.isNaN(issuedAt.getTime())) {
      throw new Error('Invalid ticket issue date.');
    }

    const issuedAtLabel = issuedAt.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata'
    });

    const total = Number(row.total_amount || 0);
    const advance = Number(row.advance_amount || 0);
    const balance = Math.max(0, total - advance);

    const currency = row.currency || 'INR';

    const publicBase = (
      process.env.PUBLIC_API_URL ||
      `http://localhost:${process.env.PORT || 5000}`
    ).replace(/\/+$/, '');

    const qrPayload =
      `${publicBase}/api/tickets/verify/${row.ticket_code}`;

    const qrData = await QRCode.toDataURL(qrPayload, {
      errorCorrectionLevel: 'H',
      margin: 1,
      width: 320,
      color: {
        dark: '#123D30',
        light: '#FFFFFF'
      }
    });

    const qrBuffer = Buffer.from(
      qrData.split(',')[1],
      'base64'
    );

    // Dynamic instructions.
    const instructions = ['The advance booking amount paid is non-refundable.'];

     instructions.push(
        'For couple packages, valid government-issued photo ID is mandatory for both guests at the time of entry.'
      );

    if (row.pickup_drop_selected === true) {
      instructions.push(
        'If you have booked the pickup and drop service, please contact our team using the phone number provided on our website.'
      );
    }

    // PDF setup: A5 landscape.
    const doc = new PDFDocument({
      size: 'A5',
      layout: 'landscape',
      margin: 25,
      info: {
        Title: `MyBestResort Ticket ${row.ticket_code}`,
        Author: 'MyBestResort'
      }
    });

    const filename =
      `MyBestResort-Ticket-${row.booking_reference}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`
    );

    doc.on('error', (error) => {
      if (!res.headersSent) {
        next(error);
      } else {
        res.destroy(error);
      }
    });

    doc.pipe(res);

    const W = doc.page.width;
    const H = doc.page.height;

    // Background
    doc.rect(0, 0, W, H).fill('#FFFFFF');

    // Premium green header
    doc.rect(0, 0, W, 88).fill('#123D30');

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(23)
      .text('mybestresort', 32, 19);

    doc
      .fillColor('#D7F36B')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('Dil ke suno, MyBestResort chuno.', 33, 49);

    doc
      .fillColor('#D7E9DE')
      .font('Helvetica')
      .fontSize(7)
      .text('OFFICIAL DIGITAL BOOKING TICKET', 33, 65);

    // Entry pass badge
    doc.roundedRect(W - 145, 25, 112, 29, 14)
      .fill('#D7F36B');

    doc
      .fillColor('#123D30')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('ENTRY PASS', W - 145, 35, {
        width: 112,
        align: 'center'
      });

    // Destination details
    doc
      .fillColor('#123D30')
      .font('Helvetica-Bold')
      .fontSize(18)
      .text(
        String(row.listing_name_snapshot || 'Destination'),
        32,
        103,
        { width: W - 200 }
      );

    doc
      .fillColor('#718078')
      .font('Helvetica')
      .fontSize(8)
      .text(
        `${String(row.listing_type_snapshot || '').toUpperCase()}  |  BOOKING CONFIRMED`,
        33,
        127
      );

    // QR code
    doc.image(qrBuffer, W - 130, 96, {
      fit: [94, 94],
      align: 'center'
    });

    doc
      .fillColor('#64746A')
      .font('Helvetica')
      .fontSize(7)
      .text('SCAN TO VERIFY TICKET', W - 145, 193, {
        width: 125,
        align: 'center'
      });

    // Visit information cards
    const infoY = 151;
    const infoGap = 9;
    const infoX = 32;
    const infoWidth = 375;
    const infoCardWidth = (infoWidth - infoGap * 2) / 3;

    const infoCards = [
      ['VISIT DATE', visitDate],
      [
        'GUESTS',
        `${row.adult_quantity ?? 0} Adults, ${row.child_quantity ?? 0} Children`
      ],
      ['CUSTOMER', row.customer_name || 'Customer']
    ];

    infoCards.forEach(([label, value], index) => {
      const x = infoX + index * (infoCardWidth + infoGap);

      doc.roundedRect(x, infoY, infoCardWidth, 48, 7)
        .fill('#F1F6EE');

      doc
        .fillColor('#718078')
        .font('Helvetica-Bold')
        .fontSize(7)
        .text(label, x + 10, infoY + 10);

      doc
        .fillColor('#183F31')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(String(value), x + 10, infoY + 25, {
          width: infoCardWidth - 18,
          ellipsis: true
        });
    });

    // Payment summary heading
    doc
      .fillColor('#123D30')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('PAYMENT SUMMARY', 32, 216);

    // Highlighted payment cards
    const paymentY = 233;
    const paymentGap = 10;
    const paymentWidth = W - 64;
    const paymentCardWidth = (paymentWidth - paymentGap * 2) / 3;

    const paymentCards = [
      {
        label: 'TOTAL AMOUNT',
        value: money(total, currency),
        background: '#F1F6EE',
        color: '#183F31'
      },
      {
        label: 'ADVANCE PAID',
        value: money(advance, currency),
        background: '#E6F4E9',
        color: '#167447'
      },
      {
        label: 'BALANCE DUE',
        value: money(balance, currency),
        background: '#FFF2D9',
        color: '#9A5B00'
      }
    ];

    paymentCards.forEach((card, index) => {
      const x = 32 + index * (paymentCardWidth + paymentGap);

      doc.roundedRect(
        x,
        paymentY,
        paymentCardWidth,
        55,
        8
      ).fill(card.background);

      doc
        .fillColor(card.color)
        .font('Helvetica-Bold')
        .fontSize(7)
        .text(card.label, x + 12, paymentY + 11);

      doc
        .font('Helvetica-Bold')
        .fontSize(16)
        .text(card.value, x + 12, paymentY + 27);
    });

    // Balance explanation
    doc
      .fillColor('#718078')
      .font('Helvetica')
      .fontSize(7)
      .text(
        'Balance due = Total amount - Advance paid',
        34,
        294
      );

    // Booking reference
    doc
      .fillColor('#718078')
      .font('Helvetica-Bold')
      .fontSize(7)
      .text('BOOKING REFERENCE', 34, 307);

    doc
      .fillColor('#183F31')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(row.booking_reference, 34, 319);

    // Important instructions card
    const instructionY = 340;
    const instructionHeight = 32 + instructions.length * 12;

    doc
      .roundedRect(
        32,
        instructionY,
        W - 64,
        instructionHeight,
        7
      )
      .fill('#F1F6EE');

    doc
      .fillColor('#174532')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text('IMPORTANT INSTRUCTIONS', 43, instructionY + 9);

    doc
      .fillColor('#405A4A')
      .font('Helvetica')
      .fontSize(6.5);

    instructions.forEach((line, index) => {
      doc.text(
        `${index + 1}. ${line}`,
        43,
        instructionY + 24 + index * 12,
        {
          width: W - 90,
          lineBreak: false
        }
      );
    });

    // Ticket footer
    doc
      .fillColor('#829087')
      .font('Helvetica')
      .fontSize(6)
      .text(
        `Ticket ID: ${row.ticket_code}  |  Issued: ${issuedAtLabel}`,
        33,
        H - 13,
        {
          width: W - 66,
          align: 'left'
        }
      );

    doc.end();

  } catch (error) {
    next(error);
  }
}

export async function verifyTicketCode(req, res, next) {
  const code = String(req.params.ticketCode || '').trim();

  if (!/^[0-9a-f-]{36}$/i.test(code)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid ticket code.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT
          t.ticket_code,
          t.issued_at,
          t.checked_in_at,
          b.booking_reference,
          b.listing_name_snapshot,
          b.visit_date::text AS visit_date_text,
          b.status
       FROM booking_tickets t
       JOIN bookings b ON b.id = t.booking_id
       WHERE t.ticket_code = $1
       LIMIT 1`,
      [code]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        valid: false,
        message: 'Ticket not found.'
      });
    }

    const row = result.rows[0];

    const paid = await pool.query(
      `SELECT 1
       FROM payments
       WHERE booking_id = (
         SELECT booking_id
         FROM booking_tickets
         WHERE ticket_code = $1
       )
       AND provider = 'razorpay'
       AND status = 'captured'
       LIMIT 1`,
      [code]
    );

    if (!paid.rowCount) {
      return res.status(403).json({
        success: false,
        valid: false,
        message: 'Advance payment is not verified.'
      });
    }

    const alreadyCheckedIn = Boolean(row.checked_in_at);

    return res.json({
      success: true,
      valid: !alreadyCheckedIn && row.status === 'confirmed',
      alreadyCheckedIn,
      bookingReference: row.booking_reference,
      destination: row.listing_name_snapshot,
      visitDate: dateLabel(row.visit_date_text)
    });

  } catch (error) {
    next(error);
  }
}
