// Logical backup of the whole database (+ optionally the local file storage),
// readable without PostgreSQL tools. Every table is exported as JSON from ONE
// repeatable-read snapshot, so the backup is consistent even while the app runs.
//
//   node scripts/db-backup.mjs [label]            # uses DATABASE_URL from .env
//   DATABASE_URL=postgres://… node scripts/db-backup.mjs production
//
// Output: backups/<label>-<timestamp>/{<table>.json, manifest.json, files/…}
// Restore with scripts/db-restore.mjs. backups/ is git- and deploy-ignored:
// it contains personal data (users, activity) — keep it private.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

// Keep date/time values exactly as stored. node-postgres would otherwise parse
// `timestamp without time zone` (Prisma's DateTime, stored in UTC) as LOCAL time
// and shift every value by the machine's UTC offset.
for (const oid of [1082, 1114, 1184]) pg.types.setTypeParser(oid, (value) => value);

if (existsSync('.env')) process.loadEnvFile('.env');
const connectionString = process.env.BACKUP_DATABASE_URL || process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is not set.');

const label = (process.argv[2] || 'backup').replace(/[^a-z0-9-]/gi, '-');
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.resolve('backups', `${label}-${stamp}`);
mkdirSync(outDir, { recursive: true });

const client = new pg.Client({ connectionString });
await client.connect();
const manifest = { createdAt: new Date().toISOString(), database: new URL(connectionString).host, tables: {}, columnTypes: {} };

try {
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const { rows: tables } = await client.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`,
  );
  for (const { table_name: table } of tables) {
    const { rows: columns } = await client.query(
      `SELECT column_name, data_type, udt_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
      [table],
    );
    const { rows } = await client.query(`SELECT * FROM "${table}"`);
    writeFileSync(path.join(outDir, `${table}.json`), JSON.stringify(rows, null, 1));
    manifest.tables[table] = rows.length;
    manifest.columnTypes[table] = Object.fromEntries(columns.map((c) => [c.column_name, c.data_type === 'USER-DEFINED' ? c.udt_name : c.data_type]));
  }
  await client.query('COMMIT');
} finally {
  await client.end();
}

// Local file storage (PDFs and covers). Remote storage is backed up by its provider.
const storageDir = path.resolve(process.env.STORAGE_LOCAL_DIR || './storage');
if ((process.env.STORAGE_PROVIDER || 'local') === 'local' && existsSync(storageDir) && !process.argv.includes('--no-files')) {
  cpSync(storageDir, path.join(outDir, 'files'), { recursive: true });
  manifest.files = 'files/ (copy of local storage)';
}

writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`[backup] ${outDir}`);
for (const [table, count] of Object.entries(manifest.tables)) console.log(`  ${table.padEnd(22)} ${count}`);
