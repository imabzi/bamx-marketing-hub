// Server-side image handling for uploaded thumbnails/post images and for
// resized card variants. Uses @napi-rs/canvas (already used for PDF covers),
// so no extra native dependency is needed.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { ApiError } from './http';
import { sniffImage } from './imageType';

export const MAX_IMAGE_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel request bodies are limited to 4.5 MB
const MASTER_MAX_EDGE = 1920;


async function encode(image: Awaited<ReturnType<typeof loadImage>>, maxWidth: number, maxEdge = Infinity) {
  const scale = Math.min(1, maxWidth / image.width, maxEdge / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  return { buffer: await canvas.encode('webp', 82), width, height };
}

/**
 * Validates an uploaded image and stores a clean, re-encoded WebP master
 * (max 1920 px). Re-encoding drops metadata (e.g. GPS EXIF) and anything that
 * is not pixel data.
 */
export async function normaliseUploadedImage(body: Buffer) {
  if (body.length === 0) throw new ApiError(400, 'empty_upload', 'No image was received.');
  if (body.length > MAX_IMAGE_UPLOAD_BYTES) throw new ApiError(413, 'file_too_large', 'The image must be smaller than 4 MB.');
  if (!sniffImage(body)) throw new ApiError(415, 'unsupported_image', 'Upload a JPEG, PNG or WebP image.');
  let image;
  try {
    image = await loadImage(body);
  } catch {
    throw new ApiError(415, 'unsupported_image', 'The image could not be read.');
  }
  if (image.width < 200 || image.height < 200) throw new ApiError(400, 'image_too_small', 'The image must be at least 200 × 200 pixels.');
  return encode(image, Infinity, MASTER_MAX_EDGE);
}

/** Card widths that may be requested with ?w= (a fixed list keeps the CDN cache small). */
export const IMAGE_WIDTHS = [320, 480, 640, 960] as const;

export const parseWidth = (value: string | null) => {
  const width = Number(value);
  return (IMAGE_WIDTHS as readonly number[]).includes(width) ? width : null;
};

/** Resized WebP variant of a stored image (never upscaled). */
export async function resizeToWebp(source: Buffer, width: number) {
  return (await encode(await loadImage(source), width)).buffer;
}
