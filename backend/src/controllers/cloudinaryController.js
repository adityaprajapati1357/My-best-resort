import { randomUUID } from 'node:crypto';
import { fileTypeFromBuffer } from 'file-type';
import { pool } from '../config/db.js';
import { destroyCloudinaryImage, uploadImageBuffer } from '../config/cloudinary.js';

const ALLOWED_TYPES = new Set(['resort', 'activity']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const MAX_FILES = 10;
const MAX_FILE_SIZE = 8 * 1024 * 1024;

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function slugify(value) {
  return String(value || '').toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90) || 'new-listing';
}

function parsePublicIds(value) {
  if (!Array.isArray(value) || value.length > 40) fail('publicIds must be an array containing at most 40 asset IDs.');
  const values = [...new Set(value.map((entry) => String(entry || '').trim()).filter(Boolean))];
  for (const publicId of values) {
    if (!publicId.startsWith('mybestresort/') || publicId.length > 240 || publicId.includes('..') || /[?#\\]/.test(publicId)) {
      fail('One or more Cloudinary asset IDs are invalid.');
    }
  }
  return values;
}

async function safeDestroy(publicIds) {
  const ids = [...new Set(publicIds.filter(Boolean))];
  if (!ids.length) return;
  const results = await Promise.allSettled(ids.map((id) => destroyCloudinaryImage(id)));
  for (const [index, result] of results.entries()) {
    if (result.status === 'rejected') {
      console.error(`Cloudinary cleanup failed for ${ids[index]}:`, result.reason?.message || result.reason);
    }
  }
}

export async function uploadListingImages(req, res, next) {
  const uploadedAssets = [];
  try {
    const type = String(req.body?.type || '').toLowerCase();
    if (!ALLOWED_TYPES.has(type)) fail('type must be resort or activity.');
    const files = Array.isArray(req.files) ? req.files : [];
    if (!files.length) fail('Choose at least one image to upload.');
    if (files.length > MAX_FILES) fail(`Upload at most ${MAX_FILES} images at a time.`);

    const slug = slugify(req.body?.slug);
    for (const file of files) {
      if (!file.buffer || file.size > MAX_FILE_SIZE) fail('Each image must be 8 MB or smaller.', 413);
      const detected = await fileTypeFromBuffer(file.buffer);
      if (!detected || !ALLOWED_MIME_TYPES.has(detected.mime)) {
        fail(`${file.originalname || 'Selected file'} is not a supported image. Use JPG, PNG, WEBP or AVIF.`);
      }

      const safeBaseName = slugify(file.originalname?.replace(/\.[^.]+$/, '') || 'image');
      const uniqueId = randomUUID();
      const publicId = `mybestresort/${type}/${slug}/${safeBaseName}-${uniqueId}`;
      const result = await uploadImageBuffer(file.buffer, {
        public_id: publicId,
        asset_folder: `mybestresort/${type}/${slug}`,
        tags: ['mybestresort', type],
        overwrite: false,
        unique_filename: false,
        use_filename: false,
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'avif'],
      });

      uploadedAssets.push({
        url: result.secure_url,
        publicId: result.public_id,
        width: result.width,
        height: result.height,
        bytes: result.bytes,
        format: result.format,
      });
    }

    return res.status(201).json({
      success: true,
      message: `${uploadedAssets.length} image(s) uploaded successfully. Save the listing to attach them.`,
      data: uploadedAssets,
    });
  } catch (error) {
    await safeDestroy(uploadedAssets.map((asset) => asset.publicId));
    return next(error);
  }
}

export async function cleanupUnusedListingImages(req, res, next) {
  try {
    const publicIds = parsePublicIds(req.body?.publicIds || []);
    if (!publicIds.length) return res.status(200).json({ success: true, deleted: 0, skipped: 0 });

    const references = await pool.query(
      `SELECT cover_image_public_id AS public_id
       FROM listings
       WHERE cover_image_public_id = ANY($1::text[])
       UNION
       SELECT cloudinary_public_id AS public_id
       FROM listing_photos
       WHERE cloudinary_public_id = ANY($1::text[])`,
      [publicIds],
    );
    const inUse = new Set(references.rows.map((row) => row.public_id).filter(Boolean));
    const unused = publicIds.filter((id) => !inUse.has(id));
    await safeDestroy(unused);

    return res.status(200).json({
      success: true,
      deleted: unused.length,
      skipped: publicIds.length - unused.length,
      message: 'Unused uploaded images cleaned up. Images still referenced by listings were kept.',
    });
  } catch (error) { return next(error); }
}

export async function cleanupCloudinaryListingAssets(publicIds = []) {
  await safeDestroy(publicIds);
}
