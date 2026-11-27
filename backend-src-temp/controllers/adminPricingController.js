import { pool } from '../config/db.js';

const DAY_NUMBERS = { monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 7 };
const DAY_KEYS = Object.fromEntries(Object.entries(DAY_NUMBERS).map(([key, value]) => [value, key]));

function fail(message, status = 400) { const error = new Error(message); error.status = status; throw error; }
function numberAtLeastZero(value, label, fallback = 0) {
  const number = value === undefined || value === '' ? fallback : Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 9999999999) fail(`${label} must be a valid non-negative number.`);
  return number;
}
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
async function ensureListing(id) {
  const result = await pool.query('SELECT id FROM listings WHERE id = $1', [id]);
  if (!result.rowCount) fail('Listing not found.', 404);
}

export async function getListingPrices(req, res, next) {
  try {
    await ensureListing(req.params.id);
    const [weekday, overrides] = await Promise.all([
      pool.query(`SELECT weekday_number, adult_price, child_price, adult_commission, child_commission
                  FROM weekday_prices WHERE listing_id=$1 ORDER BY weekday_number`, [req.params.id]),
      pool.query(`SELECT price_date, adult_price, child_price, adult_commission, child_commission
                  FROM date_price_overrides WHERE listing_id=$1 ORDER BY price_date`, [req.params.id]),
    ]);
    const weekdayPrices = {};
    for (const row of weekday.rows) {
      const key = DAY_KEYS[row.weekday_number];
      weekdayPrices[key] = {
        adults: String(row.adult_price), kids: String(row.child_price),
        adultCommission: String(row.adult_commission), kidCommission: String(row.child_commission),
      };
    }
    const dateOverrides = {};
    for (const row of overrides) {
      const date = typeof row.price_date === 'string' ? row.price_date.slice(0, 10) : new Date(row.price_date).toISOString().slice(0, 10);
      dateOverrides[date] = {
        adults: String(row.adult_price), kids: String(row.child_price),
        adultCommission: String(row.adult_commission), kidCommission: String(row.child_commission),
      };
    }
    return res.status(200).json({ success: true, data: { weekdayPrices, dateOverrides } });
  } catch (error) { return next(error); }
}

export async function upsertWeekdayPrice(req, res, next) {
  try {
    await ensureListing(req.params.id);
    const dayKey = String(req.body?.dayKey || '').toLowerCase();
    const weekdayNumber = DAY_NUMBERS[dayKey];
    if (!weekdayNumber) fail('dayKey must be a weekday name such as monday or sunday.');
    const adult = numberAtLeastZero(req.body?.adults, 'Adult price');
    const child = numberAtLeastZero(req.body?.kids, 'Child price');
    const adultCommission = numberAtLeastZero(req.body?.adultCommission, 'Adult commission');
    const childCommission = numberAtLeastZero(req.body?.kidCommission, 'Child commission');
    const result = await pool.query(
      `INSERT INTO weekday_prices
        (listing_id, weekday_number, adult_price, child_price, adult_commission, child_commission)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (listing_id, weekday_number) DO UPDATE SET
        adult_price=EXCLUDED.adult_price, child_price=EXCLUDED.child_price,
        adult_commission=EXCLUDED.adult_commission, child_commission=EXCLUDED.child_commission
       RETURNING weekday_number, adult_price, child_price, adult_commission, child_commission`,
      [req.params.id, weekdayNumber, adult, child, adultCommission, childCommission],
    );
    const row = result.rows[0];
    return res.status(200).json({ success: true, data: {
      dayKey, adults: String(row.adult_price), kids: String(row.child_price),
      adultCommission: String(row.adult_commission), kidCommission: String(row.child_commission),
    } });
  } catch (error) { return next(error); }
}

export async function upsertDatePriceOverride(req, res, next) {
  try {
    await ensureListing(req.params.id);
    const { date } = req.params;
    if (!validDate(date)) fail('Date must use YYYY-MM-DD format.');
    const adult = numberAtLeastZero(req.body?.adults, 'Adult price');
    const child = numberAtLeastZero(req.body?.kids, 'Child price');
    const adultCommission = numberAtLeastZero(req.body?.adultCommission, 'Adult commission');
    const childCommission = numberAtLeastZero(req.body?.kidCommission, 'Child commission');
    const result = await pool.query(
      `INSERT INTO date_price_overrides
        (listing_id, price_date, adult_price, child_price, adult_commission, child_commission)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (listing_id, price_date) DO UPDATE SET
        adult_price=EXCLUDED.adult_price, child_price=EXCLUDED.child_price,
        adult_commission=EXCLUDED.adult_commission, child_commission=EXCLUDED.child_commission
       RETURNING price_date, adult_price, child_price, adult_commission, child_commission`,
      [req.params.id, date, adult, child, adultCommission, childCommission],
    );
    const row = result.rows[0];
    return res.status(200).json({ success: true, message: 'Special date price saved.', data: {
      date, adults: String(row.adult_price), kids: String(row.child_price),
      adultCommission: String(row.adult_commission), kidCommission: String(row.child_commission),
    } });
  } catch (error) { return next(error); }
}

export async function deleteDatePriceOverride(req, res, next) {
  try {
    if (!validDate(req.params.date)) fail('Date must use YYYY-MM-DD format.');
    const result = await pool.query(
      'DELETE FROM date_price_overrides WHERE listing_id=$1 AND price_date=$2 RETURNING price_date',
      [req.params.id, req.params.date],
    );
    if (!result.rowCount) return res.status(404).json({ success: false, message: 'Special date price not found.' });
    return res.status(200).json({ success: true, message: 'Special date price removed.' });
  } catch (error) { return next(error); }
}
