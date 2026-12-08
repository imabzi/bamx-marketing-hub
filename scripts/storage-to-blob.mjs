// Copies local private storage (PDFs, covers, logos) into the PRIVATE Vercel Blob
// store, keeping every key unchanged — database storage keys stay valid, so no
// PublicationVersion record has to be modified. Safe to re-run: objects that
// already exist with the same size are skipped. Nothing is deleted.
//
//   BLOB_READ_WRITE_TOKEN=… node scripts/storage-to-blob.mjs <files dir> [<backup dir to verify against>]
//
// <files dir>: ./storage or backups/<folder>/files. With a backup dir, every
// PublicationVersion's PDF and cover key (and the workspace logo) is checked.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { BlobNotFoundError, head, put } from '@vercel/blob';

const [filesDir, backupDir] = process.argv.slice(2);
if (!filesDir) throw new Error('Usage: node scripts/storage-to-blob.mjs <files dir> [<backup dir>]');
if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('Set BLOB_READ_WRITE_TOKEN (vercel env pull).');

const TYPES = { '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

async function remoteSize(key) {
  try {
    return (await head(key)).size;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  }
}

let uploaded = 0;
let skipped = 0;
for (const file of walk(filesDir)) {
  const key = path.relative(filesDir, file).split(path.sep).join('/');
  const size = statSync(file).size;
  if ((await remoteSize(key)) === size) {
    skipped++;
    continue;
  }
  await put(key, readFileSync(file), {
    access: 'private',
    contentType: TYPES[path.extname(key).toLowerCase()] ?? 'application/octet-stream',
    addRandomSuffix: false,
    allowOverwrite: true,
    multipart: size > 16 * 1024 * 1024,
  });
  if ((await remoteSize(key)) !== size) throw new Error(`Size mismatch after upload: ${key}`);
  uploaded++;
  console.log(`  uploaded ${key} (${(size / 1024 / 1024).toFixed(2)} MB)`);
}
console.log(`[storage] uploaded ${uploaded}, already present ${skipped}`);

if (backupDir) {
  const read = (table) => JSON.parse(readFileSync(path.join(backupDir, `${table}.json`), 'utf8'));
  const expected = [];
  for (const v of read('PublicationVersion')) {
    expected.push({ key: v.storageKey, size: v.fileSize, what: `version ${v.versionNumber} PDF of ${v.publicationId}` });
    if (v.coverKey) expected.push({ key: v.coverKey, what: `version ${v.versionNumber} cover of ${v.publicationId}` });
  }
  for (const w of read('Workspace')) if (w.logoStorageKey) expected.push({ key: w.logoStorageKey, what: 'workspace logo' });
  let bad = 0;
  for (const item of expected) {
    const size = await remoteSize(item.key);
    const ok = size !== null && (item.size === undefined || size === item.size);
    if (!ok) bad++;
    console.log(`  ${ok ? 'ok     ' : 'MISSING'} ${item.what}${item.size ? ` (${size} / ${item.size} bytes)` : ''}`);
  }
  console.log(`[storage] verified ${expected.length - bad}/${expected.length} referenced objects`);
  if (bad) process.exit(1);
}
