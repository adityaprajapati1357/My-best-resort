import { pool } from '../config/db.js';

const ALLOWED_KEYS = new Set(['resorts', 'activities']);
function fail(message, status = 400) { const error = new Error(message); error.status = status; throw error; }
function mapCard(row) {
  return {
    id: row.card_key,
    title: row.title,
    description: row.description,
    image: row.image_url,
    eyebrow: row.eyebrow,
    enabled: row.is_enabled,
  };
}

export async function getHomepageCards(req, res, next) {
  try {
    const result = await pool.query('SELECT * FROM homepage_category_cards ORDER BY card_key');
    const data = Object.fromEntries(result.rows.map((row) => [row.card_key, mapCard(row)]));
    return res.status(200).json({ success: true, data });
  } catch (error) { return next(error); }
}

export async function updateHomepageCard(req, res, next) {
  try {
    const { cardKey } = req.params;
    if (!ALLOWED_KEYS.has(cardKey)) fail('cardKey must be resorts or activities.');
    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const image = String(req.body?.image ?? '').trim();
    const eyebrow = String(req.body?.eyebrow ?? '').trim();
    const enabled = req.body?.enabled;
    if (!title || title.length > 100) fail('Title is required and must be at most 100 characters.');
    if (!description || description.length > 500) fail('Description is required and must be at most 500 characters.');
    if (!image || image.length > 2048) fail('A valid image URL is required.');
    let parsed;
    try { parsed = new URL(image); } catch { fail('Image must be a valid URL.'); }
    if (!['http:', 'https:'].includes(parsed.protocol)) fail('Image must use HTTP or HTTPS.');
    if (eyebrow.length > 100) fail('Eyebrow must be at most 100 characters.');
    if (typeof enabled !== 'boolean') fail('enabled must be true or false.');

    const result = await pool.query(
      `UPDATE homepage_category_cards
       SET title=$2, description=$3, image_url=$4, eyebrow=$5, is_enabled=$6
       WHERE card_key=$1 RETURNING *`,
      [cardKey, title, description, image, eyebrow, enabled],
    );
    if (!result.rowCount) return res.status(404).json({ success: false, message: 'Homepage card not found. Run the initial schema seed first.' });
    return res.status(200).json({ success: true, message: 'Homepage card updated.', data: mapCard(result.rows[0]) });
  } catch (error) { return next(error); }
}
