// Restores a backup made by scripts/db-backup.mjs into a database whose schema
// is already migrated (`npx prisma migrate deploy`). Safe to re-run:
//  - ids, slugs, version numbers and storage keys are kept exactly,
//  - existing rows are never changed or deleted (INSERT … ON CONFLICT DO NOTHING),
//  - nothing is dropped or truncated.
//
//   RESTORE_DATABASE_URL="postgres://…" node scripts/db-restore.mjs backups/<folder> [--dry-run] [--with-uploads]
//
// The target must be given explicitly (never read from .env) so a restore can't
// hit the wrong database by accident. Staged uploads (unfinished wizard uploads)
// are skipped unless --with-uploads is passed.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

for (const oid of [1082, 1114, 1184]) pg.types.setTypeParser(oid, (value) => value);

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
const dryRun = args.includes('--dry-run');
const withUploads = args.includes('--with-uploads');
const target = process.env.RESTORE_DATABASE_URL;
if (!dir) throw new Error('Usage: node scripts/db-restore.mjs backups/<folder> [--dry-run] [--with-uploads]');
if (!target) throw new Error('Set RESTORE_DATABASE_URL to the target database.');

const manifest = JSON.parse(readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
// Backups taken before a table existed (e.g. Podcast, SocialPost) simply have no rows for it.
const read = (table) => (table in manifest.tables ? JSON.parse(readFileSync(path.join(dir, `${table}.json`), 'utf8')) : []);

// Parents before children. Publication <-> PublicationVersion reference each
// other, so publications go in without currentVersionId first, then it is set.
const ORDER = ['Workspace', 'User', 'WorkspaceMember', 'Collection', 'Podcast', 'SocialPost', 'Publication', 'PublicationVersion', ...(withUploads ? ['Upload'] : []), 'ActivityLog', 'AnalyticsEvent'];
const unknown = Object.keys(manifest.tables).filter((t) => !ORDER.includes(t) && t !== '_prisma_migrations' && t !== 'Upload');
if (unknown.length) throw new Error(`Backup contains tables this script does not know: ${unknown.join(', ')}`);

const client = new pg.Client({ connectionString: target });
await client.connect();
console.log(`[restore] ${dir} -> ${new URL(target).host}${dryRun ? ' (dry run)' : ''}`);

const before = {};
for (const table of ORDER) before[table] = (await client.query(`SELECT count(*)::int AS n FROM "${table}"`)).rows[0].n;

try {
  await client.query('BEGIN');
  for (const table of ORDER) {
    const rows = read(table);
    const types = manifest.columnTypes[table] ?? {};
    let inserted = 0;
    for (const row of rows) {
      const record = { ...row };
      if (table === 'Publication') record.currentVersionId = null;
      const columns = Object.keys(record);
      const values = columns.map((column) => {
        const value = record[column];
        const type = types[column];
        return (type === 'json' || type === 'jsonb') && value !== null ? JSON.stringify(value) : value;
      });
      const sql = `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')}) ON CONFLICT DO NOTHING`;
      inserted += (await client.query(sql, values)).rowCount;
    }
    if (table === 'PublicationVersion') {
      // Re-link each publication to its current version (only where not set yet).
      for (const publication of read('Publication')) {
        if (!publication.currentVersionId) continue;
        await client.query(`UPDATE "Publication" SET "currentVersionId" = $1 WHERE id = $2 AND "currentVersionId" IS NULL`, [publication.currentVersionId, publication.id]);
      }
    }
    console.log(`  ${table.padEnd(20)} backup ${String(rows.length).padStart(4)}  inserted ${String(inserted).padStart(4)}  (already there: ${rows.length - inserted})`);
  }
  if (dryRun) await client.query('ROLLBACK');
  else await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  throw error;
}

// Verification: every backup row must now exist in the target.
let missing = 0;
for (const table of ORDER) {
  const ids = read(table).map((r) => r.id);
  if (!ids.length || dryRun) continue;
  const { rows } = await client.query(`SELECT count(*)::int AS n FROM "${table}" WHERE id = ANY($1)`, [ids]);
  const after = (await client.query(`SELECT count(*)::int AS n FROM "${table}"`)).rows[0].n;
  if (rows[0].n !== ids.length) missing += ids.length - rows[0].n;
  console.log(`  verify ${table.padEnd(20)} backup ${String(ids.length).padStart(4)}  found ${String(rows[0].n).padStart(4)}  target total ${after} (was ${before[table]})`);
}
if (!dryRun) {
  const { rows } = await client.query(`SELECT count(*)::int AS n FROM "Publication" p WHERE p."currentVersionId" IS NULL AND EXISTS (SELECT 1 FROM "PublicationVersion" v WHERE v."publicationId" = p.id)`);
  if (rows[0].n) console.warn(`  WARNING: ${rows[0].n} publication(s) with versions but no current version`);
}
await client.end();
if (missing) {
  console.error(`[restore] ${missing} row(s) missing after restore`);
  process.exit(1);
}
console.log(dryRun ? '[restore] dry run complete — nothing written' : '[restore] complete — all backup rows present');
