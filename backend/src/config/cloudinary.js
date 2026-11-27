import { v2 as cloudinary } from 'cloudinary';

let configured = false;

export function getCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    const error = new Error('Cloudinary is not configured. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET to backend/.env.');
    error.status = 503;
    throw error;
  }

  if (!configured) {
    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
    configured = true;
  }

  return cloudinary;
}

export function uploadImageBuffer(buffer, options = {}) {
  const client = getCloudinary();
  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        resource_type: 'image',
        overwrite: false,
        unique_filename: true,
        use_filename: true,
        ...options,
      },
      (error, result) => {
        if (error) return reject(error);
        return resolve(result);
      },
    );
    stream.end(buffer);
  });
}

export async function destroyCloudinaryImage(publicId) {
  if (!publicId) return { result: 'not_found' };
  return getCloudinary().uploader.destroy(publicId, {
    resource_type: 'image',
    invalidate: true,
  });
}
