import { pool } from '../config/db.js';

export const WEEKDAY_KEYS = {
  1: 'monday', 2: 'tuesday', 3: 'wednesday', 4: 'thursday',
  5: 'friday', 6: 'saturday', 7: 'sunday',
};

export function formatCurrency(value) {
  const amount = Number(value) || 0;
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function mapListing(row) {
  return {
    id: row.id,
    type: row.listing_type,
    slug: row.slug,
    name: row.name,
    location: row.location,
    category: row.category,
    image: row.cover_image_url,
    imagePublicId: row.cover_image_public_id ?? null,
    description: row.short_description,
    additionalInfo: row.additional_info ?? '',
    tag: row.short_tag ?? '',
    enabled: row.is_published,
    advancePerPerson: Number(row.advance_per_person),
    pickupDropEnabled: row.pickup_drop_enabled,
    pickupDropPrice: Number(row.pickup_drop_price),
    displayOrder: row.display_order,
    photos: [],
    photoAssets: [],
    weekdayPrices: {},
    dateOverrides: {},
    price: 'Price not configured',
  };
}

export async function attachListingDetails(listings, db = pool) {
  if (listings.length === 0) return listings;
  const ids = listings.map((item) => item.id);
  const [photoResult, weekdayResult, overrideResult] = await Promise.all([
    db.query(
      `SELECT listing_id, photo_url, cloudinary_public_id, sort_order
       FROM listing_photos
       WHERE listing_id = ANY($1::uuid[])
       ORDER BY sort_order ASC, created_at ASC`,
      [ids],
    ),
    db.query(
      `SELECT listing_id, weekday_number, adult_price, child_price, adult_commission, child_commission
       FROM weekday_prices WHERE listing_id = ANY($1::uuid[]) ORDER BY weekday_number ASC`,
      [ids],
    ),
    db.query(
      `SELECT listing_id, price_date, adult_price, child_price, adult_commission, child_commission
       FROM date_price_overrides WHERE listing_id = ANY($1::uuid[]) ORDER BY price_date ASC`,
      [ids],
    ),
  ]);

  const byId = new Map(listings.map((item) => [item.id, item]));
  for (const row of photoResult.rows) {
    const item = byId.get(row.listing_id);
    if (!item) continue;
    item.photos.push(row.photo_url);
    item.photoAssets.push({ url: row.photo_url, publicId: row.cloudinary_public_id ?? null });
  }

  for (const row of weekdayResult.rows) {
    const item = byId.get(row.listing_id);
    const dayKey = WEEKDAY_KEYS[row.weekday_number];
    if (!item || !dayKey) continue;
    item.weekdayPrices[dayKey] = {
      adults: String(row.adult_price), kids: String(row.child_price),
      adultCommission: String(row.adult_commission), kidCommission: String(row.child_commission),
    };
  }

  for (const row of overrideResult.rows) {
    const item = byId.get(row.listing_id);
    if (!item) continue;
    const dateKey = typeof row.price_date === 'string' ? row.price_date.slice(0, 10) : new Date(row.price_date).toISOString().slice(0, 10);
    item.dateOverrides[dateKey] = {
      adults: String(row.adult_price), kids: String(row.child_price),
      adultCommission: String(row.adult_commission), kidCommission: String(row.child_commission),
    };
  }

  for (const item of listings) {
    const adultPrices = Object.values(item.weekdayPrices)
      .map((rates) => Number(rates.adults)).filter((price) => Number.isFinite(price) && price >= 0);
    if (adultPrices.length > 0) item.price = `From ${formatCurrency(Math.min(...adultPrices))}`;
  }
  return listings;
}

const LISTING_SELECT = `
  SELECT id, listing_type, slug, name, location, category,
         cover_image_url, cover_image_public_id, short_description, additional_info, short_tag,
         is_published, advance_per_person, pickup_drop_enabled, pickup_drop_price, display_order
  FROM listings
`;

function removeInternalCommissionFields(listings) {
  return listings.map((item) => ({
    ...item,
    weekdayPrices: Object.fromEntries(Object.entries(item.weekdayPrices || {}).map(([day, rates]) => [day, {
      adults: rates.adults,
      kids: rates.kids,
    }])),
    dateOverrides: Object.fromEntries(Object.entries(item.dateOverrides || {}).map(([date, rates]) => [date, {
      adults: rates.adults,
      kids: rates.kids,
    }])),
  }));
}

export async function getPublicListings(req, res, next) {
  try {
    const { type } = req.query;
    if (type && !['resort', 'activity'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Invalid type. Use type=resort or type=activity.' });
    }
    const result = await pool.query(
      `${LISTING_SELECT}
       WHERE is_published = TRUE AND ($1::text IS NULL OR listing_type = $1)
       ORDER BY listing_type ASC, display_order ASC, created_at DESC`,
      [type || null],
    );
    const listings = await attachListingDetails(result.rows.map(mapListing));
    return res.status(200).json({ success: true, count: listings.length, data: removeInternalCommissionFields(listings) });
  } catch (error) { return next(error); }
}

export async function getPublicListingBySlug(req, res, next) {
  try {
    const { type, slug } = req.params;
    if (!['resort', 'activity'].includes(type)) return res.status(400).json({ success: false, message: 'Invalid listing type.' });
    const result = await pool.query(
      `${LISTING_SELECT} WHERE listing_type = $1 AND slug = $2 AND is_published = TRUE LIMIT 1`,
      [type, slug],
    );
    if (result.rowCount === 0) return res.status(404).json({ success: false, message: 'Listing not found.' });
    const [listing] = await attachListingDetails(result.rows.map(mapListing));
    return res.status(200).json({ success: true, data: removeInternalCommissionFields([listing])[0] });
  } catch (error) { return next(error); }
}

export { LISTING_SELECT };
