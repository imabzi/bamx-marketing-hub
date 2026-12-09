// Read-only health check of the database and of the PDF/image storage it references.
// Changes nothing: every query runs in a READ ONLY transaction (the optional index
// check creates the amcheck extension inside a transaction that is always rolled back).
//
//   npm run db:verify                       # DATABASE_URL + STORAGE_* from .env
//   npm run db:verify -- --quick            # skip SHA-256 hashing of the PDFs
//   VERIFY_DATABASE_URL="postgres://…" VERIFY_STORAGE_DIR="D:/…/storage" node scripts/verify-data.mjs
//
// Checks: migrations applied, row counts, relations (no dangling references),
// every publication has a current version, every storage key (PDF, cover, logo,
// thumbnail, image) exists in local storage with the recorded size and SHA-256,
// B-tree index integrity (amcheck, when the role may use it).
// Exit code 0 = all checks passed, 1 = at least one failure.
import { createHash } from 'node:crypto';
import { closeSync, createReadStream, existsSync, openSync, readdirSync, readSync, statSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

for (const oid of [1082, 1114, 1184]) pg.types.setTypeParser(oid, (value) => value);
if (!process.env.VERIFY_DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');

const quick = process.argv.includes('--quick');
const connectionString = process.env.VERIFY_DATABASE_URL || process.env.DATABASE_URL;
if (!connectionString) {
  console.error('[verify] DATABASE_URL is not set (create .env from .env.example, or set VERIFY_DATABASE_URL).');
  process.exit(1);
}
const provider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
const storageDir = path.resolve(process.env.VERIFY_STORAGE_DIR || process.env.STORAGE_LOCAL_DIR || './storage');

let failures = 0;
let warnings = 0;
const pass = (msg) => console.log(`  PASS  ${msg}`);
const fail = (msg) => { failures++; console.log(`  FAIL  ${msg}`); };
const warn = (msg) => { warnings++; console.log(`  WARN  ${msg}`); };
const info = (msg) => console.log(`        ${msg}`);

/** Checks the first bytes: %PDF for .pdf, FFD8 for .jpg, RIFF…WEBP for .webp, PNG signature for .png. */
function validSignature(file) {
  const head = Buffer.alloc(12);
  const fd = openSync(file, 'r');
  try { readSync(fd, head, 0, 12, 0); } finally { closeSync(fd); }
  switch (path.extname(file).toLowerCase()) {
    case '.pdf': return head.subarray(0, 4).toString('latin1') === '%PDF';
    case '.jpg': case '.jpeg': return head[0] === 0xff && head[1] === 0xd8;
    case '.webp': return head.subarray(0, 4).toString('latin1') === 'RIFF' && head.subarray(8, 12).toString('latin1') === 'WEBP';
    case '.png': return head[0] === 0x89 && head.subarray(1, 4).toString('latin1') === 'PNG';
    default: return true;
  }
}

const sha256 = (file) =>
  new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(file).on('data', (d) => hash.update(d)).on('end', () => resolve(hash.digest('hex'))).on('error', reject);
  });

const client = new pg.Client({ connectionString, connectionTimeoutMillis: 10000 });
try {
  await client.connect();
} catch (error) {
  console.error(`[verify] Cannot connect to ${new URL(connectionString).host}: ${error.message}`);
  console.error('[verify] Start the database first (npm run dev:all or npm run db:dev).');
  process.exit(1);
}
const q = async (sql, params) => (await client.query(sql, params)).rows;

console.log(`[verify] database ${new URL(connectionString).host}${new URL(connectionString).pathname}`);
const [{ version, encoding }] = await q(`SELECT current_setting('server_version') AS version, current_setting('server_encoding') AS encoding`);
info(`PostgreSQL ${version}, encoding ${encoding}`);
if (encoding === 'UTF8') pass('database encoding is UTF8');
else fail(`database encoding is ${encoding}, expected UTF8 (Arabic text would fail)`);

// ── Index integrity (amcheck) — in its own transaction, always rolled back ──
try {
  await client.query('BEGIN');
  await client.query('CREATE EXTENSION IF NOT EXISTS amcheck');
  const indexes = await q(`SELECT c.relname AS name, c.oid FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_am a ON a.oid = c.relam WHERE n.nspname = 'public' AND a.amname = 'btree'`);
  for (const index of indexes) await client.query('SELECT bt_index_check($1::regclass, true)', [index.oid]);
  pass(`B-tree index structure and heap consistency (${indexes.length} indexes, amcheck)`);
} catch (error) {
  warn(`index check skipped (${error.message.split('\n')[0]})`);
} finally {
  await client.query('ROLLBACK').catch(() => undefined);
}

await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
try {
  // ── Migrations ──
  const hasMigrations = (await q(`SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS ok`))[0].ok;
  if (!hasMigrations) {
    fail('schema not created: run `npx prisma migrate deploy`, then restore a backup or `npm run db:seed`');
    throw new Error('stop');
  }
  const migrationsOnDisk = existsSync('prisma/migrations')
    ? readdirSync('prisma/migrations', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
    : [];
  const applied = await q(`SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY migration_name`);
  const finished = applied.filter((m) => m.finished_at && !m.rolled_back_at).map((m) => m.migration_name);
  const broken = applied.filter((m) => !m.finished_at && !m.rolled_back_at);
  const pending = migrationsOnDisk.filter((m) => !finished.includes(m));
  if (broken.length) fail(`failed/unfinished migrations: ${broken.map((m) => m.migration_name).join(', ')}`);
  else if (pending.length) fail(`pending migrations (run \`npx prisma migrate deploy\`): ${pending.join(', ')}`);
  else pass(`all ${finished.length} migrations applied (${finished.join(', ')})`);

  // ── Row counts ──
  const tables = (await q(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations' ORDER BY 1`)).map((r) => r.table_name);
  const counts = {};
  for (const t of tables) counts[t] = (await q(`SELECT count(*)::int AS n FROM "${t}"`))[0].n;
  info(`rows: ${Object.entries(counts).map(([t, n]) => `${t} ${n}`).join(', ')}`);
  if (!counts.Workspace) fail('no workspace: restore a backup (scripts/db-restore.mjs) or run `npm run db:seed`');

  // ── Workspace, users, roles ──
  const slug = process.env.WORKSPACE_SLUG || 'bamx';
  const workspace = (await q(`SELECT id, name, slug FROM "Workspace" WHERE slug = $1`, [slug]))[0];
  if (workspace) pass(`workspace "${workspace.slug}" (${workspace.name}) exists`);
  else if (counts.Workspace) fail(`WORKSPACE_SLUG="${slug}" not found in the database`);
  const roles = await q(`SELECT m.role, count(*)::int AS n FROM "WorkspaceMember" m GROUP BY 1 ORDER BY 1`);
  info(`members by role: ${roles.map((r) => `${r.role} ${r.n}`).join(', ') || 'none'}`);
  if (roles.some((r) => r.role === 'ADMIN')) pass('at least one ADMIN member');
  else fail('no ADMIN member: nobody can manage the workspace');

  // ── Relations (dangling references would break pages) ──
  const dangling = [
    ['Publication.currentVersionId → own version', `SELECT count(*)::int AS n FROM "Publication" p LEFT JOIN "PublicationVersion" v ON v.id = p."currentVersionId" WHERE p."currentVersionId" IS NOT NULL AND (v.id IS NULL OR v."publicationId" <> p.id)`],
    ['Publication.collectionId', `SELECT count(*)::int AS n FROM "Publication" p LEFT JOIN "Collection" c ON c.id = p."collectionId" WHERE p."collectionId" IS NOT NULL AND c.id IS NULL`],
    ['WorkspaceMember.userId', `SELECT count(*)::int AS n FROM "WorkspaceMember" m LEFT JOIN "User" u ON u.id = m."userId" WHERE u.id IS NULL`],
    ['AnalyticsEvent.publicationId', `SELECT count(*)::int AS n FROM "AnalyticsEvent" e LEFT JOIN "Publication" p ON p.id = e."publicationId" WHERE p.id IS NULL`],
  ];
  for (const [label, sql] of dangling) {
    const n = (await q(sql))[0].n;
    if (n) fail(`${label}: ${n} dangling reference(s)`);
  }
  pass('relations: no dangling references');

  // ── Publications ──
  const publications = await q(`
    SELECT p.id, p.slug, p.title, p.status, p.listed, p."currentVersionId",
           v."versionNumber", v."storageKey", v."coverKey", v."fileSize", v.sha256, v."pageCount"
    FROM "Publication" p LEFT JOIN "PublicationVersion" v ON v.id = p."currentVersionId"
    ORDER BY p."publicationDate" NULLS LAST, p.slug`);
  console.log(`\n[verify] publications (${publications.length})`);
  for (const p of publications) {
    const state = `${p.status}${p.listed ? '' : ', unlisted'}`;
    if (!p.currentVersionId) {
      (p.status === 'PUBLISHED' ? fail : warn)(`${p.slug} (${state}) has no current PDF version`);
      continue;
    }
    info(`${p.slug}  "${p.title}"  ${state}  v${p.versionNumber}, ${p.pageCount} pages, ${(p.fileSize / 1048576).toFixed(1)} MB`);
  }
  const published = publications.filter((p) => p.status === 'PUBLISHED' && p.currentVersionId);
  pass(`${published.length} published publication(s) with a current PDF version`);

  // ── Storage references ──
  console.log(`\n[verify] storage (${provider}${provider === 'local' ? `: ${storageDir}` : ''})`);
  const refs = [];
  for (const v of await q(`SELECT v.id, p.slug, v."versionNumber", v."storageKey", v."coverKey", v."fileSize", v.sha256 FROM "PublicationVersion" v JOIN "Publication" p ON p.id = v."publicationId" ORDER BY p.slug, v."versionNumber"`)) {
    refs.push({ what: `${v.slug} v${v.versionNumber} PDF`, key: v.storageKey, size: v.fileSize, sha256: v.sha256, required: true });
    if (v.coverKey) refs.push({ what: `${v.slug} v${v.versionNumber} cover`, key: v.coverKey, required: true });
  }
  for (const u of await q(`SELECT id, "storageKey", "coverKey", "consumedAt" FROM "Upload"`)) {
    // Consumed wizard uploads are temporary; their files may already be cleaned up.
    refs.push({ what: `upload ${u.id} PDF`, key: u.storageKey, required: !u.consumedAt });
    if (u.coverKey) refs.push({ what: `upload ${u.id} cover`, key: u.coverKey, required: !u.consumedAt });
  }
  for (const c of await q(`SELECT slug, "coverStorageKey" FROM "Collection" WHERE "coverStorageKey" IS NOT NULL`)) refs.push({ what: `collection ${c.slug} cover`, key: c.coverStorageKey, required: true });
  for (const w of await q(`SELECT slug, "logoStorageKey" FROM "Workspace" WHERE "logoStorageKey" IS NOT NULL`)) refs.push({ what: `workspace ${w.slug} logo`, key: w.logoStorageKey, required: true });
  for (const p of await q(`SELECT slug, "thumbnailKey" FROM "Podcast" WHERE "thumbnailKey" IS NOT NULL`)) refs.push({ what: `podcast ${p.slug} thumbnail`, key: p.thumbnailKey, required: true });
  const socialImage = (await q(`SELECT column_name FROM information_schema.columns WHERE table_name = 'SocialPost' AND column_name IN ('imageKey', 'imageStorageKey')`))[0]?.column_name;
  if (socialImage) for (const s of await q(`SELECT id, "${socialImage}" AS key FROM "SocialPost" WHERE "${socialImage}" IS NOT NULL`)) refs.push({ what: `social post ${s.id} image`, key: s.key, required: true });

  if (provider !== 'local') {
    warn(`STORAGE_PROVIDER=${provider}: files are not on this disk, so ${refs.length} storage reference(s) were not checked here`);
  } else if (!existsSync(storageDir)) {
    fail(`storage directory ${storageDir} does not exist: restore the files/ folder of the backup there`);
  } else {
    let ok = 0;
    for (const ref of refs) {
      const file = path.join(storageDir, ...ref.key.split('/'));
      if (!existsSync(file)) {
        (ref.required ? fail : warn)(`${ref.what}: missing file ${ref.key}`);
        continue;
      }
      const size = statSync(file).size;
      if (ref.size != null && size !== ref.size) { fail(`${ref.what}: size ${size} ≠ recorded ${ref.size}`); continue; }
      if (ref.sha256 && !quick) {
        const actual = await sha256(file);
        if (actual !== ref.sha256) { fail(`${ref.what}: SHA-256 mismatch (file changed or corrupt)`); continue; }
      }
      if (!validSignature(file)) { fail(`${ref.what}: file content does not match its type (${path.extname(file)})`); continue; }
      ok++;
    }
    pass(`${ok}/${refs.length} referenced files present${quick ? ' (size checked)' : ' (size and SHA-256 checked)'}`);
  }
} catch (error) {
  if (error.message !== 'stop') throw error;
} finally {
  await client.query('ROLLBACK').catch(() => undefined);
  await client.end();
}

console.log(`\n[verify] ${failures ? `FAILED: ${failures} problem(s)` : 'ALL CHECKS PASSED'}${warnings ? `, ${warnings} warning(s)` : ''}`);
process.exit(failures ? 1 : 0);
