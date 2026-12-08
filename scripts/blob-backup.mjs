// Downloads every object of the private Vercel Blob store (PDFs, covers, logos)
// into backups/<folder>/files/, keeping the keys as paths. Restore (or move to
// another store) with: node scripts/storage-to-blob.mjs backups/<folder>/files
//
//   BLOB_READ_WRITE_TOKEN=… node scripts/blob-backup.mjs backups/<folder>
//
// Use the same folder as scripts/db-backup.mjs so records and files match.
// Temporary objects (incoming/, */uploads/) are skipped.
import { createWriteStream, existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { get, list } from '@vercel/blob';

const outDir = process.argv[2];
if (!outDir) throw new Error('Usage: node scripts/blob-backup.mjs backups/<folder>');
if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('Set BLOB_READ_WRITE_TOKEN (vercel env pull).');

let cursor;
let downloaded = 0;
let skipped = 0;
let bytes = 0;
do {
  const page = await list({ cursor, limit: 1000 });
  for (const blob of page.blobs) {
    if (blob.pathname.startsWith('incoming/') || blob.pathname.includes('/uploads/')) continue;
    const target = path.join(outDir, 'files', ...blob.pathname.split('/'));
    if (existsSync(target) && statSync(target).size === blob.size) {
      skipped++;
      continue;
    }
    mkdirSync(path.dirname(target), { recursive: true });
    const result = await get(blob.pathname, { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200) throw new Error(`Could not read ${blob.pathname}`);
    await pipeline(Readable.fromWeb(result.stream), createWriteStream(target));
    if (statSync(target).size !== blob.size) throw new Error(`Size mismatch for ${blob.pathname}`);
    downloaded++;
    bytes += blob.size;
  }
  cursor = page.hasMore ? page.cursor : undefined;
} while (cursor);
console.log(`[blob-backup] ${downloaded} downloaded (${(bytes / 1024 / 1024).toFixed(1)} MB), ${skipped} already present -> ${path.join(outDir, 'files')}`);
