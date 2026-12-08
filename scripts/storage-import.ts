// Copies a folder of stored files (PDFs, covers, logos, thumbnails) into the
// storage provider configured by the environment — local disk, S3-compatible,
// Azure Blob or Vercel Blob — through the app's own storage drivers. Every
// object key stays exactly as it was, so the database records (storageKey,
// coverKey, logoStorageKey, …) remain valid without any change.
//
// Typical use when moving to new infrastructure:
//   1. node scripts/blob-backup.mjs backups/<folder>          (download from Vercel Blob)
//   2. STORAGE_PROVIDER=s3 STORAGE_BUCKET=… npx tsx scripts/storage-import.ts backups/<folder>/files --dry-run
//   3. … same without --dry-run, then verify the summary.
//
// Safe to re-run: objects that already exist with the same size are skipped.
// Nothing is ever deleted. Pass a backup folder with --verify <backup dir> to
// check that every PublicationVersion PDF/cover in that backup now exists.
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

if (existsSync('.env')) process.loadEnvFile('.env'); // never overrides variables that are already set

const { values: args, positionals } = parseArgs({
  allowPositionals: true,
  options: { 'dry-run': { type: 'boolean', default: false }, verify: { type: 'string' } },
});

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield full;
  }
}

async function main() {
  const filesDir = positionals[0];
  if (!filesDir || !existsSync(filesDir)) throw new Error('Usage: npx tsx scripts/storage-import.ts <files dir> [--dry-run] [--verify <backup dir>]');
  const { storage, contentTypeFor } = await import('../src/lib/storage');
  const root = path.resolve(filesDir);
  const dryRun = args['dry-run'];
  console.log(`[storage-import] ${root} -> ${storage.name}${dryRun ? ' (dry run)' : ''}`);

  let copied = 0;
  let skipped = 0;
  let bytes = 0;
  for (const file of walk(root)) {
    const key = path.relative(root, file).split(path.sep).join('/');
    // Temporary objects (browser uploads not yet validated, unfinished wizard uploads) are not migrated.
    if (key.startsWith('incoming/') || key.includes('/uploads/')) continue;
    const size = statSync(file).size;
    if ((await storage.size(key)) === size) {
      skipped++;
      continue;
    }
    if (!dryRun) await storage.put(key, createReadStream(file), { contentType: contentTypeFor(key), size });
    copied++;
    bytes += size;
  }
  console.log(`[storage-import] ${dryRun ? 'would copy' : 'copied'} ${copied} object(s) (${(bytes / 1024 / 1024).toFixed(1)} MB), ${skipped} already present`);

  if (args.verify) {
    const read = (table: string) => {
      const file = path.join(args.verify!, `${table}.json`);
      return (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []) as Record<string, string | null>[];
    };
    const keys = [
      ...read('PublicationVersion').flatMap((v) => [v.storageKey, v.coverKey]),
      ...read('Workspace').map((w) => w.logoStorageKey),
      ...read('Collection').map((c) => c.coverStorageKey),
      ...read('Podcast').map((p) => p.thumbnailKey),
      ...read('SocialPost').map((s) => s.imageKey),
    ].filter((key): key is string => Boolean(key));
    let missing = 0;
    for (const key of keys) {
      if ((await storage.size(key)) === null) {
        missing++;
        console.error(`  MISSING ${key}`);
      }
    }
    console.log(`[storage-import] verify: ${keys.length - missing}/${keys.length} referenced objects present`);
    if (missing) process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
