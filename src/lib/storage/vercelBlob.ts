import { BlobNotFoundError, copy, del, get, head, list, put } from '@vercel/blob';
import { Readable } from 'node:stream';
import { assertValidKey, type ByteRange, type StorageDriver } from './types';

/**
 * Vercel Blob in a PRIVATE store. Objects are never publicly addressable: the
 * app's route handlers authorise each request and stream the bytes (exactly as
 * with the local/S3/Azure drivers). Keys are used as Blob pathnames unchanged,
 * so database storage keys are portable between providers.
 *
 * Credentials: BLOB_READ_WRITE_TOKEN (set by Vercel when the store is connected).
 */
export class VercelBlobStorage implements StorageDriver {
  readonly name = 'vercel-blob';

  constructor(private readonly token?: string) {}

  private get auth() {
    return this.token ? { token: this.token } : {};
  }

  async put(key: string, body: Buffer | Readable, options: { contentType: string; size: number }) {
    assertValidKey(key);
    await put(key, body, {
      ...this.auth,
      access: 'private',
      contentType: options.contentType,
      addRandomSuffix: false,
      allowOverwrite: true,
      // Large PDFs: parallel parts with retries.
      multipart: options.size > 16 * 1024 * 1024,
    });
  }

  async get(key: string, range?: ByteRange) {
    assertValidKey(key);
    const result = await get(key, {
      ...this.auth,
      access: 'private',
      headers: range ? { Range: `bytes=${range.start}-${range.end}` } : undefined,
    });
    if (!result || result.statusCode !== 200) return null;
    const contentRange = result.headers.get('content-range');
    const size = contentRange ? Number(contentRange.split('/')[1]) : result.blob.size;
    return {
      stream: Readable.fromWeb(result.stream as import('node:stream/web').ReadableStream),
      size,
      contentType: result.blob.contentType,
    };
  }

  async size(key: string) {
    assertValidKey(key);
    try {
      return (await head(key, this.auth)).size;
    } catch (error) {
      if (error instanceof BlobNotFoundError) return null;
      throw error;
    }
  }

  async copy(fromKey: string, toKey: string, contentType: string) {
    assertValidKey(fromKey);
    assertValidKey(toKey);
    await copy(fromKey, toKey, { ...this.auth, access: 'private', contentType, addRandomSuffix: false, allowOverwrite: true });
  }

  async delete(key: string) {
    assertValidKey(key);
    await del(key, this.auth);
  }

  async deletePrefix(prefix: string) {
    let cursor: string | undefined;
    do {
      const page = await list({ ...this.auth, prefix, cursor, limit: 1000 });
      if (page.blobs.length) await del(page.blobs.map((blob) => blob.url), this.auth);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }
}
