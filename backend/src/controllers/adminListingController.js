import { pool } from '../config/db.js';
import { cleanupCloudinaryListingAssets } from './cloudinaryController.js';
import { attachListingDetails, mapListing, LISTING_SELECT } from './listingController.js';

const DAY_NUMBERS = {
  monday: 1, tuesday: 2, wednesday: 3, thursday: 4,
  friday: 5, saturday: 6, sunday: 7,
};
const DAY_KEYS = Object.keys(DAY_NUMBERS);

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function normalizeType(value) {
  if (value === 'resorts') return 'resort';
  if (value === 'activities') return 'activity';
  if (value === 'resort' || value === 'activity') return value;
  fail('Type must be resorts, activities, resort or activity.');
}

function slugify(value) {
  return String(value || '').toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'new-listing';
}

function requireText(value, label, maxLength) {
  const text = String(value ?? '').trim();
  if (!text) fail(`${label} is required.`);
  if (text.length > maxLength) fail(`${label} must be ${maxLength} characters or fewer.`);
  return text;
}

function optionalText(value, maxLength, label) {
  const text = String(value ?? '').trim();
  if (text.length > maxLength) fail(`${label} must be ${maxLength} characters or fewer.`);
  return text;
}

function requireUrl(value, label) {
  const text = requireText(value, label, 2048);
  let parsed;
  try { parsed = new URL(text); } catch { fail(`${label} must be a valid URL.`); }
  if (!['http:', 'https:'].includes(parsed.protocol)) fail(`${label} must start with http:// or https://.`);
  return text;
}

function parseCloudinaryPublicId(value, label = 'Cloudinary public ID') {
  if (value === undefined || value === null || value === '') return null;
  const publicId = String(value).trim();
  if (publicId.length > 240 || !publicId.startsWith('mybestresort/') || publicId.includes('..') || /[?#\\]/.test(publicId)) {
    fail(`${label} is invalid or is outside the MyBestResort Cloudinary folder.`);
  }
  return publicId;
}

function optionalBoolean(value, label, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') fail(`${label} must be true or false.`);
  return value;
}

function numberAtLeastZero(value, label, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 9999999999) fail(`${label} must be a valid non-negative number.`);
  return number;
}

function parsePhotos(body) {
  const source = body?.photoAssets;
  if (source !== undefined) {
    if (!Array.isArray(source)) fail('photoAssets must be an array.');
    if (source.length > 40) fail('A listing can have at most 40 gallery photos.');
    const seen = new Set();
    return source.map((photo, index) => {
      if (!photo || typeof photo !== 'object') fail(`Gallery photo ${index + 1} is invalid.`);
      return {
        url: requireUrl(photo.url, `Photo ${index + 1} URL`),
        publicId: parseCloudinaryPublicId(photo.publicId, `Photo ${index + 1} public ID`),
      };
    }).filter((photo) => !seen.has(photo.url) && seen.add(photo.url));
  }

  if (body?.photos === undefined) return undefined;
  if (!Array.isArray(body.photos)) fail('photos must be an array of image URLs.');
  if (body.photos.length > 40) fail('A listing can have at most 40 gallery photos.');
  const seen = new Set();
  return body.photos.map((photo, index) => ({ url: requireUrl(photo, `Photo ${index + 1}`), publicId: null }))
    .filter((photo) => !seen.has(photo.url) && seen.add(photo.url));
}

function buildDefaultWeekdayRates(baseAdultPrice) {
  const base = numberAtLeastZero(baseAdultPrice, 'startingAdultPrice', 0);
  return DAY_KEYS.map((day) => {
    const weekend = day === 'saturday' || day === 'sunday';
    return {
      dayNumber: DAY_NUMBERS[day], adult: base + (weekend ? 200 : 0),
      child: Math.round(base * 0.6) + (weekend ? 100 : 0),
      adultCommission: 0, childCommission: 0,
    };
  });
}

async function replacePhotos(client, listingId, photos) {
  await client.query('DELETE FROM listing_photos WHERE listing_id = $1', [listingId]);
  for (let index = 0; index < photos.length; index += 1) {
    const photo = photos[index];
    await client.query(
      `INSERT INTO listing_photos (listing_id, photo_url, cloudinary_public_id, sort_order)
       VALUES ($1, $2, $3, $4)`,
      [listingId, photo.url, photo.publicId, index + 1],
    );
  }
}

async function fetchAdminListing(id) {
  const result = await pool.query(`${LISTING_SELECT} WHERE id = $1 LIMIT 1`, [id]);
  if (result.rowCount === 0) return null;
  const [item] = await attachListingDetails(result.rows.map(mapListing));
  return item;
}

async function collectListingCloudinaryIds(db, listingId) {
  const [listingResult, photoResult] = await Promise.all([
    db.query('SELECT cover_image_public_id FROM listings WHERE id = $1', [listingId]),
    db.query('SELECT cloudinary_public_id FROM listing_photos WHERE listing_id = $1', [listingId]),
  ]);
  if (!listingResult.rowCount) return [];
  return [
    listingResult.rows[0].cover_image_public_id,
    ...photoResult.rows.map((row) => row.cloudinary_public_id),
  ].filter(Boolean);
}

function handleDbError(error, next) {
  if (error.code === '23505') return next(Object.assign(new Error('A listing with this slug or photo URL already exists.'), { status: 409 }));
  if (error.code === '23503') return next(Object.assign(new Error('This listing is linked to existing bookings and cannot be deleted. Hide it instead.'), { status: 409 }));
  if (error.code === '22P02') return next(Object.assign(new Error('Invalid listing ID or field format.'), { status: 400 }));
  return next(error);
}

export async function getAdminListings(req, res, next) {
  try {
    const type = req.query.type ? normalizeType(req.query.type) : null;
    const result = await pool.query(
      `${LISTING_SELECT}
       WHERE ($1::text IS NULL OR listing_type = $1)
       ORDER BY listing_type ASC, display_order ASC, created_at DESC`,
      [type],
    );
    const items = await attachListingDetails(result.rows.map(mapListing));
    return res.status(200).json({ success: true, count: items.length, data: items });
  } catch (error) { return handleDbError(error, next); }
}

export async function createAdminListing(req, res, next) {
  const client = await pool.connect();
  try {
    const type = normalizeType(req.body?.type);
    const name = requireText(req.body?.name, 'Name', 100);
    const rawSlug = String(req.body?.slug ?? '').trim();
    const slug = optionalText(rawSlug || slugify(name), 160, 'Slug');
    const location = requireText(req.body?.location, 'Location', 120);
    const category = requireText(req.body?.category, 'Category', 100);
    const image = requireUrl(req.body?.image, 'Cover image URL');
    const imagePublicId = parseCloudinaryPublicId(req.body?.imagePublicId, 'Cover image public ID');
    const description = requireText(req.body?.description, 'Short description', 1000);
    const additionalInfo = optionalText(req.body?.additionalInfo, 30000, 'Additional information');
    const tag = optionalText(req.body?.tag, 60, 'Short tag');
    const enabled = optionalBoolean(req.body?.enabled, 'enabled', true);
    const advance = numberAtLeastZero(req.body?.advancePerPerson, 'Advance per person', 70);
    const pickupEnabled = optionalBoolean(req.body?.pickupDropEnabled, 'pickupDropEnabled', false);
    const pickupPrice = numberAtLeastZero(req.body?.pickupDropPrice, 'Pickup & drop price', 100);
    const displayOrder = Number.isInteger(Number(req.body?.displayOrder)) && req.body?.displayOrder !== undefined
      ? Number(req.body.displayOrder) : null;
    const photos = parsePhotos(req.body) ?? [];
    const rates = buildDefaultWeekdayRates(req.body?.startingAdultPrice);

    await client.query('BEGIN');
    const orderResult = displayOrder === null
      ? await client.query('SELECT COALESCE(MAX(display_order), 0) + 1 AS next_order FROM listings WHERE listing_type = $1', [type])
      : null;
    const order = displayOrder ?? Number(orderResult.rows[0].next_order);
    const inserted = await client.query(
      `INSERT INTO listings
        (listing_type, slug, name, location, category, cover_image_url, cover_image_public_id,
         short_description, additional_info, short_tag, is_published,
         advance_per_person, pickup_drop_enabled, pickup_drop_price, display_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       RETURNING id`,
      [type, slug, name, location, category, image, imagePublicId, description, additionalInfo, tag,
       enabled, advance, pickupEnabled, pickupPrice, order],
    );
    const id = inserted.rows[0].id;
    await replacePhotos(client, id, photos);
    for (const rate of rates) {
      await client.query(
        `INSERT INTO weekday_prices
          (listing_id, weekday_number, adult_price, child_price, adult_commission, child_commission)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [id, rate.dayNumber, rate.adult, rate.child, rate.adultCommission, rate.childCommission],
      );
    }
    await client.query('COMMIT');
    const item = await fetchAdminListing(id);
    return res.status(201).json({ success: true, message: 'Listing created.', data: item });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return handleDbError(error, next);
  } finally { client.release(); }
}

export async function updateAdminListing(req, res, next) {
  const client = await pool.connect();
  let previousCloudinaryIds = [];
  let keepCloudinaryIds = [];
  try {
    const { id } = req.params;
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM listings WHERE id = $1 FOR UPDATE', [id]);
    if (currentResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Listing not found.' });
    }
    const current = currentResult.rows[0];
    const currentPhotoResult = await client.query('SELECT photo_url, cloudinary_public_id FROM listing_photos WHERE listing_id = $1', [id]);
    previousCloudinaryIds = [current.cover_image_public_id, ...currentPhotoResult.rows.map((row) => row.cloudinary_public_id)].filter(Boolean);

    const name = req.body?.name === undefined ? current.name : requireText(req.body.name, 'Name', 100);
    const rawSlug = req.body?.slug === undefined ? undefined : String(req.body.slug).trim();
    const slug = rawSlug !== undefined ? optionalText(rawSlug || slugify(name), 160, 'Slug') : (name !== current.name ? slugify(name) : current.slug);
    const location = req.body?.location === undefined ? current.location : requireText(req.body.location, 'Location', 120);
    const category = req.body?.category === undefined ? current.category : requireText(req.body.category, 'Category', 100);
    const image = req.body?.image === undefined ? current.cover_image_url : requireUrl(req.body.image, 'Cover image URL');
    const imagePublicId = req.body?.imagePublicId !== undefined
      ? parseCloudinaryPublicId(req.body.imagePublicId, 'Cover image public ID')
      : (image === current.cover_image_url ? current.cover_image_public_id : null);
    const description = req.body?.description === undefined ? current.short_description : requireText(req.body.description, 'Short description', 1000);
    const additionalInfo = req.body?.additionalInfo === undefined ? current.additional_info : optionalText(req.body.additionalInfo, 30000, 'Additional information');
    const tag = req.body?.tag === undefined ? current.short_tag : optionalText(req.body.tag, 60, 'Short tag');
    const enabled = optionalBoolean(req.body?.enabled, 'enabled', current.is_published);
    const advance = numberAtLeastZero(req.body?.advancePerPerson, 'Advance per person', Number(current.advance_per_person));
    const pickupEnabled = optionalBoolean(req.body?.pickupDropEnabled, 'pickupDropEnabled', current.pickup_drop_enabled);
    const pickupPrice = numberAtLeastZero(req.body?.pickupDropPrice, 'Pickup & drop price', Number(current.pickup_drop_price));
    const displayOrder = req.body?.displayOrder === undefined ? current.display_order : Number(req.body.displayOrder);
    if (!Number.isInteger(displayOrder) || displayOrder < 0) fail('displayOrder must be a non-negative integer.');
    let photos = parsePhotos(req.body);
    if (photos && req.body.photoAssets === undefined) {
      const oldByUrl = new Map(currentPhotoResult.rows.map((row) => [row.photo_url, row.cloudinary_public_id]));
      photos = photos.map((photo) => ({ ...photo, publicId: oldByUrl.get(photo.url) || null }));
    }

    await client.query(
      `UPDATE listings SET
        slug=$2, name=$3, location=$4, category=$5, cover_image_url=$6, cover_image_public_id=$7,
        short_description=$8, additional_info=$9, short_tag=$10, is_published=$11,
        advance_per_person=$12, pickup_drop_enabled=$13, pickup_drop_price=$14,
        display_order=$15
       WHERE id=$1`,
      [id, slug, name, location, category, image, imagePublicId, description, additionalInfo, tag,
       enabled, advance, pickupEnabled, pickupPrice, displayOrder],
    );
    if (photos !== undefined) await replacePhotos(client, id, photos);
    keepCloudinaryIds = [imagePublicId, ...(photos === undefined ? currentPhotoResult.rows.map((row) => row.cloudinary_public_id) : photos.map((photo) => photo.publicId))].filter(Boolean);
    await client.query('COMMIT');
    const item = await fetchAdminListing(id);
    const keep = new Set(keepCloudinaryIds);
    await cleanupCloudinaryListingAssets(previousCloudinaryIds.filter((publicId) => !keep.has(publicId)));
    return res.status(200).json({ success: true, message: 'Listing updated.', data: item });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return handleDbError(error, next);
  } finally { client.release(); }
}

export async function setListingVisibility(req, res, next) {
  try {
    if (typeof req.body?.enabled !== 'boolean') fail('enabled must be true or false.');
    const result = await pool.query(
      `UPDATE listings SET is_published = $2 WHERE id = $1
       RETURNING id, listing_type, slug, name, is_published`,
      [req.params.id, req.body.enabled],
    );
    if (result.rowCount === 0) return res.status(404).json({ success: false, message: 'Listing not found.' });
    return res.status(200).json({ success: true, message: 'Listing visibility updated.', data: result.rows[0] });
  } catch (error) { return handleDbError(error, next); }
}

export async function deleteAdminListing(req, res, next) {
  try {
    const publicIds = await collectListingCloudinaryIds(pool, req.params.id);
    const result = await pool.query('DELETE FROM listings WHERE id = $1 RETURNING id, name', [req.params.id]);
    if (result.rowCount === 0) return res.status(404).json({ success: false, message: 'Listing not found.' });
    await cleanupCloudinaryListingAssets(publicIds);
    return res.status(200).json({ success: true, message: 'Listing deleted.', data: result.rows[0] });
  } catch (error) { return handleDbError(error, next); }
}
