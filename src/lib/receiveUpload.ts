// Streams a raw request body to a temporary file, enforcing the size limit
// while reading (never buffers an unbounded upload in memory).
import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { open, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ApiError } from './http';
import { formatBytes } from './domain';

export interface ReceivedFile {
  path: string;
  size: number;
  sha256: string;
  head: Buffer;
  cleanup: () => Promise<void>;
}

export async function receiveUpload(request: Request, maxBytes: number): Promise<ReceivedFile> {
  return receiveStream(request.body, Number(request.headers.get('content-length') ?? 0), maxBytes);
}

/** Same as receiveUpload, for any byte stream (e.g. a PDF read back from object storage). */
export async function receiveStream(body: ReadableStream<Uint8Array> | null, declared: number, maxBytes: number): Promise<ReceivedFile> {
  if (declared > maxBytes) throw new ApiError(413, 'file_too_large', `The file is larger than the ${formatBytes(maxBytes)} limit.`);
  if (!body) throw new ApiError(400, 'empty_upload', 'No file was received.');

  const tmpPath = path.join(os.tmpdir(), `bamx-upload-${randomUUID()}.pdf`);
  const cleanup = () => rm(tmpPath, { force: true });
  const hash = createHash('sha256');
  const out = createWriteStream(tmpPath);
  let size = 0;

  try {
    const reader = body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new ApiError(413, 'file_too_large', `The file is larger than the ${formatBytes(maxBytes)} limit.`);
      }
      hash.update(value);
      if (!out.write(value)) await new Promise<void>((resolve) => out.once('drain', resolve));
    }
    await new Promise<void>((resolve, reject) => out.end((error?: Error | null) => (error ? reject(error) : resolve())));
  } catch (error) {
    out.destroy();
    await cleanup();
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'upload_interrupted', 'The upload was interrupted. Please try again.');
  }

  if (size === 0) {
    await cleanup();
    throw new ApiError(400, 'empty_upload', 'The file is empty.');
  }

  const handle = await open(tmpPath, 'r');
  const head = Buffer.alloc(Math.min(1024, size));
  await handle.read(head, 0, head.length, 0);
  await handle.close();

  return { path: tmpPath, size, sha256: hash.digest('hex'), head, cleanup };
}

/** File names are stored as display metadata only — never used in storage paths. */
export function sanitizeFileName(raw: string | null) {
  let name = raw ?? '';
  try {
    name = decodeURIComponent(name);
  } catch {
    /* keep raw */
  }
  name = name
    .replace(/[\\/]/g, '_')
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '')
    .trim()
    .slice(0, 180);
  if (!name) name = 'document.pdf';
  if (!name.toLowerCase().endsWith('.pdf')) name += '.pdf';
  return name;
}
