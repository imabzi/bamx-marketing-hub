// Image type detection from the file's bytes (the declared MIME type is never
// trusted). Kept free of native dependencies so any route can use it.

/** PNG, JPEG or WebP, or null. SVG is deliberately rejected (it can carry scripts). */
export function sniffImage(bytes: Buffer): { ext: string; contentType: string } | null {
  if (bytes[0] === 0x89 && bytes.subarray(1, 4).toString() === 'PNG') return { ext: 'png', contentType: 'image/png' };
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: 'jpg', contentType: 'image/jpeg' };
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return { ext: 'webp', contentType: 'image/webp' };
  return null;
}
