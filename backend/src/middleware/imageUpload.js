import multer from 'multer';

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MAX_FILES = 10;
const allowedMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_FILES,
    fields: 4,
    parts: MAX_FILES + 4,
  },
  fileFilter(req, file, callback) {
    if (!allowedMimeTypes.has(file.mimetype)) {
      const error = new Error('Only JPG, PNG, WEBP and AVIF image files are allowed.');
      error.status = 400;
      return callback(error);
    }
    return callback(null, true);
  },
});

export function receiveListingImages(req, res, next) {
  upload.array('images', MAX_FILES)(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      error.status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      error.message = error.code === 'LIMIT_FILE_SIZE'
        ? 'Each image must be 8 MB or smaller.'
        : error.code === 'LIMIT_FILE_COUNT'
          ? `Upload at most ${MAX_FILES} images at a time.`
          : error.message;
    }
    return next(error);
  });
}
