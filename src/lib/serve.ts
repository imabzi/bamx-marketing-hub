// Streams a private storage object to the browser (after the caller has
// authorised the request). Supports single HTTP ranges so PDF.js can load large
// PDFs progressively, plus ETag revalidation.
import { Readable } from 'node:stream';
import { storage, type ByteRange } from './storage';

interface ServeOptions {
  fileName?: string;
  download?: boolean;
  cacheControl: string;
  etag?: string;
  contentType?: string;
}

function parseRange(header: string | null, size: number): ByteRange | 'invalid' | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (match[1] === '' && match[2] === '')) return 'invalid';
  let start: number;
  let end: number;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (start > end || start >= size) return 'invalid';
  return { start, end };
}

const asciiFallback = (name: string) => name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');

/**
 * Content type for the flipbook's PDF data. Deliberately NOT application/pdf:
 * download managers (e.g. Internet Download Manager) intercept application/pdf
 * responses — even background fetches — and turn them into file downloads,
 * which breaks the viewer. The viewer reads raw bytes; PDF.js ignores the type.
 * Real downloads use the separate download endpoints (application/pdf + attachment).
 */
export const VIEWER_DATA_CONTENT_TYPE = 'application/vnd.bamx.publication-data';

/** Viewer byte ranges: never cached (avoids browser cache-entry races), never a download. */
export function serveViewerData(request: Request, key: string, etag: string) {
  return serveObject(request, key, { cacheControl: 'private, no-store', etag, contentType: VIEWER_DATA_CONTENT_TYPE });
}

export async function serveObject(request: Request, key: string, options: ServeOptions) {
  const headers = new Headers({
    'Cache-Control': options.cacheControl,
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
  });
  if (options.etag) {
    const etag = `"${options.etag}"`;
    headers.set('ETag', etag);
    if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
  }
  if (options.fileName) {
    const disposition = options.download ? 'attachment' : 'inline';
    headers.set(
      'Content-Disposition',
      `${disposition}; filename="${asciiFallback(options.fileName)}"; filename*=UTF-8''${encodeURIComponent(options.fileName)}`,
    );
  }

  const rangeHeader = options.download ? null : request.headers.get('range');
  let range: ByteRange | null = null;
  if (rangeHeader) {
    const size = await storage.size(key);
    if (size === null) return new Response('Not found', { status: 404 });
    const parsed = parseRange(rangeHeader, size);
    if (parsed === 'invalid') {
      headers.set('Content-Range', `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    range = parsed;
  }

  const object = await storage.get(key, range ?? undefined);
  if (!object) return new Response('Not found', { status: 404 });

  headers.set('Content-Type', options.contentType ?? object.contentType);
  const body = Readable.toWeb(object.stream) as ReadableStream<Uint8Array>;
  if (range) {
    headers.set('Content-Range', `bytes ${range.start}-${range.end}/${object.size}`);
    headers.set('Content-Length', String(range.end - range.start + 1));
    return new Response(body, { status: 206, headers });
  }
  headers.set('Content-Length', String(object.size));
  return new Response(body, { status: 200, headers });
}

/**
 * Public card image: the stored original, or with ?w=<card width> a resized
 * WebP variant. URLs carrying a content fingerprint (?v=) never change, so they
 * are cached for a year by browsers and the CDN (one resize per size and region).
 */
export async function serveImage(request: Request, key: string, etag: string, contentType: string, options: { private?: boolean } = {}) {
  const url = new URL(request.url);
  const versioned = url.searchParams.has('v');
  // Images of unpublished items (seen only by signed-in members) must never enter a shared cache.
  const cacheControl = options.private
    ? 'private, no-store'
    : versioned
      ? 'public, max-age=31536000, s-maxage=31536000, immutable'
      : 'public, max-age=300, must-revalidate';
  // Loaded lazily: the native canvas module is only needed for resized variants.
  const { parseWidth, resizeToWebp } = await import('./images');
  const width = parseWidth(url.searchParams.get('w'));
  if (!width) return serveObject(request, key, { cacheControl, etag, contentType });

  const variantEtag = `"${etag}-w${width}"`;
  const headers = new Headers({ 'Cache-Control': cacheControl, ETag: variantEtag, 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding' });
  if (request.headers.get('if-none-match') === variantEtag) return new Response(null, { status: 304, headers });
  const object = await storage.get(key);
  if (!object) return new Response('Not found', { status: 404 });
  const chunks: Buffer[] = [];
  for await (const chunk of object.stream) chunks.push(chunk as Buffer);
  const webp = await resizeToWebp(Buffer.concat(chunks), width);
  headers.set('Content-Type', 'image/webp');
  headers.set('Content-Length', String(webp.length));
  return new Response(new Uint8Array(webp), { status: 200, headers });
}
