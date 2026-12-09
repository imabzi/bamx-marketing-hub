// `npm run dev` — the one command for LOCAL development: starts the local PostgreSQL
// (if needed), waits until it answers queries, applies pending migrations, checks
// that the publications and their PDF/cover files are present, then runs `next dev`
// (directly, never through npm, so there is no script recursion). Ctrl+C stops
// Next.js and then shuts the database down cleanly (only if this script started it).
// Next.js alone (database managed elsewhere): `npm run dev:web`.
//
//   npm run dev                  # http://localhost:3000
//   npm run dev -- --port 3001   # another app port (or set PORT)
//   npm run dev -- --keep-db     # leave the database running on exit
//   npm run dev -- --check       # diagnose only: start nothing, change nothing
//   npm run dev -- --restore "<backup folder>"
//                                # one-time setup on a new computer: import a db-backup.mjs
//                                # folder (records + files) into the LOCAL database
//                                # (insert-only, verified). Alternatively set
//                                # DEV_DB_RESTORE_FROM="<backup folder>" in .env: it is used
//                                # automatically while the local database has no workspace.
//   npm run dev -- --init-empty  # deliberately start with an EMPTY database (then db:seed)
//   npm run dev -- --skip-asset-check   # start even if publication files are missing
//
// The database is managed only when DATABASE_URL points at this machine on
// DEV_DB_PORT (default 54329). For any other DATABASE_URL the script just waits
// for that database and never starts, stops or migrates it. Production never runs
// this script: it uses `npm run build` + the standalone server (or Vercel) with its
// own persistent database and storage.
//
// Safety: the database is never reset, dropped or overwritten, and an empty database
// is never created silently: without existing data the script stops and explains the
// one-time restore (or --init-empty). Existing data directories are always reused.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const require = createRequire(path.join(root, 'package.json'));

const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const checkOnly = args.includes('--check');
const keepDb = args.includes('--keep-db');
const initEmpty = args.includes('--init-empty');
const skipAssetCheck = args.includes('--skip-asset-check');
const explicitRestore = argValue('--restore');
/** Backup to restore on first start: --restore, or DEV_DB_RESTORE_FROM from .env (read after preflight). */
const restoreSource = () => explicitRestore || process.env.DEV_DB_RESTORE_FROM || undefined;
const SETUP_HINT =
  'One-time setup on a new computer: restore the delivered data with\n' +
  '    npm run dev -- --restore "<path>\\handover-verified-2026-12-09T08-41-31"\n' +
  '  or set DEV_DB_RESTORE_FROM="<that path>" in .env and run `npm run dev` again (README-HANDOVER.md §6.3).\n' +
  '  For a deliberately empty development database instead: `npm run dev -- --init-empty`, then `npm run db:seed`.';

// ── Output ───────────────────────────────────────────────────────────────────
const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, text) => (color ? `\x1b[${code}m${text}\x1b[0m` : text);
const log = (msg) => console.log(`${paint('36', '[dev]')} ${msg}`);
const ok = (msg) => console.log(`${paint('36', '[dev]')} ${paint('32', '✔')} ${msg}`);
const warn = (msg) => console.warn(`${paint('36', '[dev]')} ${paint('33', 'WARNING:')} ${msg}`);
class StartupError extends Error {
  constructor(message, hint) {
    super(message);
    this.hint = hint;
  }
}
const fail = (message, hint) => {
  throw new StartupError(message, hint);
};

// ── 1. Preflight: Node, dependencies, environment ────────────────────────────
function preflight() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 13)) {
    fail(`Node.js ${process.versions.node} is too old.`, 'Install Node.js 22.13 or newer (LTS 24 recommended): https://nodejs.org');
  }
  if (!existsSync('node_modules/next/package.json') || !existsSync('node_modules/pg/package.json')) {
    fail('Dependencies are not installed.', 'Run `npm ci` in the project folder first.');
  }
  if (!existsSync('src/generated/prisma')) {
    fail('The Prisma client has not been generated.', 'Run `npm ci` (its postinstall step generates it) or `npx prisma generate`.');
  }
  if (!['.env', '.env.local', '.env.development', '.env.development.local'].some((f) => existsSync(f)) && !process.env.DATABASE_URL) {
    fail('No .env file found.', 'Copy .env.example to .env and adjust it (README-HANDOVER.md › Environment configuration).');
  }
  // Same files, order and `$` handling as Next.js itself (.env.development.local > .env.local > .env.development > .env).
  const { loadEnvConfig } = createRequire(require.resolve('next/package.json'))('@next/env');
  loadEnvConfig(root, true, { info: () => {}, error: (...m) => console.error(...m) });
  if (process.env.NODE_ENV === 'production') {
    fail(
      '`npm run dev` is the LOCAL development command and never runs with NODE_ENV=production.',
      'Production: `npm run build`, then `node .next/standalone/server.js` (or Docker / Vercel) with its own database and storage (README-HANDOVER.md §14).',
    );
  }
  if (!process.env.DATABASE_URL) fail('DATABASE_URL is not set.', 'Add DATABASE_URL to .env (see .env.example).');
  let url;
  try {
    url = new URL(process.env.DATABASE_URL);
  } catch {
    fail('DATABASE_URL is not a valid URL.', 'Expected e.g. postgresql://bamx:bamx@localhost:54329/bamx_publications');
  }
  if (!/^postgres(ql)?:$/.test(url.protocol)) fail(`DATABASE_URL must start with postgresql:// (got ${url.protocol}//).`);
  return url;
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const pg = require('pg');
const safeUrl = (url) => `${url.protocol}//${url.username ? `${decodeURIComponent(url.username)}@` : ''}${url.host}${url.pathname}`;

function portOpen(port, host = '127.0.0.1', timeout = 1500) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const done = (open) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeout, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

/** Runs `SELECT 1`; returns { ok } or { ok: false, code, message }. */
async function query(connectionString, sql = 'SELECT 1', params) {
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 5000, query_timeout: 10000 });
  client.on('error', () => {});
  try {
    await client.connect();
    const result = await client.query(sql, params);
    return { ok: true, rows: result.rows };
  } catch (error) {
    return { ok: false, code: error.code, message: error.message };
  } finally {
    await client.end().catch(() => {});
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function explainDbError(result, url) {
  switch (result.code) {
    case 'ECONNREFUSED':
      return `Nothing is listening on ${url.host}. Is the database running?`;
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return `Host "${url.hostname}" cannot be resolved. Check DATABASE_URL.`;
    case '28P01':
    case '28000':
      return 'The database rejected the user name or password in DATABASE_URL.';
    case '3D000':
      return `The database "${url.pathname.slice(1)}" does not exist on this server.`;
    case 'ECONNRESET':
    case 'ETIMEDOUT':
    case undefined:
      return `The server on ${url.host} accepts connections but does not answer (${result.message}).`;
    default:
      return `${result.code}: ${result.message}`;
  }
}

/** Process id listening on a TCP port (Windows: netstat, elsewhere: lsof). */
function listenerPid(port) {
  try {
    if (process.platform === 'win32') {
      const out = spawnSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8' }).stdout || '';
      const line = out.split(/\r?\n/).find((l) => new RegExp(`:${port}\\s+\\S+\\s+LISTENING\\s+\\d+`).test(l));
      return line?.trim().split(/\s+/).pop();
    }
    return (spawnSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], { encoding: 'utf8' }).stdout || '').trim().split('\n')[0] || undefined;
  } catch {
    return undefined;
  }
}

function processName(pid) {
  if (!pid) return undefined;
  try {
    if (process.platform === 'win32') {
      const out = spawnSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8' }).stdout || '';
      return out.split(',')[0]?.replace(/"/g, '').trim() || undefined;
    }
    return (spawnSync('ps', ['-p', pid, '-o', 'comm='], { encoding: 'utf8' }).stdout || '').trim() || undefined;
  } catch {
    return undefined;
  }
}

// ── 2. Local PostgreSQL (embedded-postgres binaries, controlled with pg_ctl) ─
// pg_ctl gives a real "fast" shutdown (checkpoint, clean state). The library's own
// stop() uses `taskkill /f` on Windows, which leaves the cluster in crash state.
async function pgBinaries() {
  const platform = { win32: 'windows', darwin: 'darwin', linux: 'linux' }[process.platform];
  const name = `@embedded-postgres/${platform}-${os.arch()}`;
  try {
    const { pg_ctl, initdb } = await import(name);
    if (!existsSync(pg_ctl) || !existsSync(initdb)) throw new Error(`missing ${pg_ctl}`);
    return { pg_ctl, initdb };
  } catch (error) {
    fail(`PostgreSQL binaries for ${process.platform}-${os.arch()} were not found (${name}).`, `Run \`npm ci\` again. Details: ${error.message}`);
  }
}

function pgCtl(bin, argv) {
  // `pg_ctl start` leaves postgres running: it must not inherit our output pipes
  // (on Windows the call would then wait until the server exits). Its output goes to -l.
  const detached = argv[0] === 'start';
  const result = spawnSync(bin, argv, { encoding: 'utf8', windowsHide: true, stdio: detached ? 'ignore' : 'pipe' });
  if (result.error) return { status: 1, output: result.error.message };
  return { status: result.status, output: `${result.stdout || ''}${result.stderr || ''}`.trim() };
}

/** Reads postmaster.pid: [pid, dataDir, startTime, port, ...]. */
function readLockFile(dataDir) {
  const file = path.join(dataDir, 'postmaster.pid');
  if (!existsSync(file)) return null;
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  return { file, pid: Number(lines[0]), port: Number(lines[3]) };
}

function tailLog(file, lines = 15) {
  if (!existsSync(file)) return '';
  return readFileSync(file, 'utf8').trim().split(/\r?\n/).slice(-lines).map((l) => `    ${l}`).join('\n');
}

async function waitForQueries(connectionString, seconds) {
  const deadline = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < deadline) {
    last = await query(connectionString);
    if (last.ok || ['28P01', '28000', '3D000'].includes(last.code)) return last;
    await sleep(1000);
  }
  return last;
}

async function manageLocalDatabase(url, port) {
  const dataDir = path.resolve(process.env.DEV_DB_DIR || '.dev-db');
  const logFile = path.resolve('.dev-db-logs', 'postgres.log');
  const user = decodeURIComponent(url.username || 'bamx');
  const password = decodeURIComponent(url.password || 'bamx');
  const database = decodeURIComponent(url.pathname.slice(1) || 'bamx_publications');
  const adminUrl = new URL(url);
  adminUrl.pathname = '/postgres';
  const state = { started: false, dataDir, logFile, pg_ctl: undefined };

  log(`Local database: ${safeUrl(url)} (data directory ${path.relative(root, dataDir) || dataDir})`);

  // 2a. Something already listens on the port.
  if (await portOpen(port)) {
    let result = await query(adminUrl.href);
    if (result.code === '57P03') result = await waitForQueries(adminUrl.href, 60); // "starting up"
    if (result.ok) {
      ok(`PostgreSQL is already running on port ${port} — reusing it${checkOnly ? '' : ' (it will be left running on exit)'}.`);
      return { ...state, reused: true };
    }
    if (result.code === '28P01' || result.code === '28000') {
      fail(
        `The PostgreSQL on port ${port} rejected the user name/password in DATABASE_URL.`,
        `The local database uses bamx / bamx (see .env.example): correct DATABASE_URL in .env. If a different PostgreSQL uses this port, stop it or move this project to another port: set DEV_DB_PORT="54330" and use port 54330 in DATABASE_URL.`,
      );
    }
    // Not answering. Is it OUR server (same data directory, same port)?
    const { pg_ctl } = await pgBinaries();
    const lock = readLockFile(dataDir);
    const status = pgCtl(pg_ctl, ['status', '-D', dataDir]);
    const listener = listenerPid(port);
    const ours = status.status === 0 && lock && lock.port === port && (!listener || Number(listener) === lock.pid);
    if (!ours) {
      const name = processName(listener);
      fail(
        `Port ${port} is occupied by another program${listener ? ` (PID ${listener}${name ? `, ${name}` : ''})` : ''} that is not a working PostgreSQL for this project.`,
        `Close that program${listener ? ` (e.g. \`taskkill /PID ${listener}\` on Windows)` : ''}, or use another port: set DEV_DB_PORT and the port in DATABASE_URL (both in .env).`,
      );
    }
    const reason = explainDbError(result, url);
    if (checkOnly) {
      warn(`The project's PostgreSQL (PID ${lock.pid}) is running but not answering: ${reason}`);
      warn('`npm run dev` would restart it with a clean fast shutdown (no data is lost).');
      return { ...state, reused: true, unhealthy: true };
    }
    warn(`The project's PostgreSQL (PID ${lock.pid}) is running but not answering: ${reason}`);
    log('This happens e.g. after sleep/hibernation. Restarting it with a clean fast shutdown (committed data is kept)…');
    let stop = pgCtl(pg_ctl, ['stop', '-D', dataDir, '-m', 'fast', '-w', '-t', '60']);
    if (stop.status !== 0) {
      warn(`Fast shutdown did not finish (${stop.output}); trying immediate shutdown (PostgreSQL recovers from its WAL on the next start).`);
      stop = pgCtl(pg_ctl, ['stop', '-D', dataDir, '-m', 'immediate', '-w', '-t', '30']);
      if (stop.status !== 0) fail(`Could not stop the unresponsive PostgreSQL (PID ${lock.pid}): ${stop.output}`, `Stop it manually (Task Manager → postgres.exe, or \`taskkill /PID ${lock.pid} /T\`), then run \`npm run dev\` again.`);
    }
    ok('Unresponsive database stopped.');
  }

  if (checkOnly) {
    if (!existsSync(path.join(dataDir, 'PG_VERSION')) && !restoreSource() && !initEmpty) {
      fail(`No local database found (${path.relative(root, dataDir) || dataDir} does not exist).`, SETUP_HINT);
    }
    log(`Nothing is running on port ${port}; \`npm run dev\` would start PostgreSQL from ${dataDir}.`);
    return { ...state, reused: true };
  }

  // 2b. Start our own server.
  const { pg_ctl, initdb } = await pgBinaries();
  state.pg_ctl = pg_ctl;
  mkdirSync(path.dirname(logFile), { recursive: true });

  if (!existsSync(path.join(dataDir, 'PG_VERSION'))) {
    if (existsSync(dataDir) && readdirSync(dataDir).length) {
      fail(`${dataDir} exists but is not a PostgreSQL data directory.`, 'Move that folder away (do not delete it before checking its contents), then run again.');
    }
    // Never create an empty database silently: the publications would just be missing.
    if (!restoreSource() && !initEmpty) {
      fail(`No local database found (${path.relative(root, dataDir) || dataDir} does not exist), so the publications cannot be shown.`, SETUP_HINT);
    }
    log(`First run on this computer: creating the local database cluster (UTF-8)${restoreSource() ? ' for the restore' : ', EMPTY (--init-empty)'}…`);
    // Always UTF-8: on Windows initdb would otherwise use the system code page
    // (e.g. WIN1252), which cannot store Arabic or other non-Latin text.
    const pwFile = path.join(os.tmpdir(), `bamx-initdb-${process.pid}.pw`);
    writeFileSync(pwFile, `${password}\n`, { mode: 0o600 });
    try {
      const init = spawnSync(initdb, [`--pgdata=${dataDir}`, `--username=${user}`, `--pwfile=${pwFile}`, '--auth=scram-sha-256', '--encoding=UTF8', '--locale=C'], { encoding: 'utf8', windowsHide: true });
      if (init.status !== 0) fail(`Creating the database cluster failed: ${`${init.stdout || ''}${init.stderr || ''}`.trim() || init.error?.message}`);
    } finally {
      rmSync(pwFile, { force: true });
    }
    ok('Database cluster created.');
  }

  // A PostgreSQL that was killed leaves postmaster.pid behind; if the OS later reuses
  // that process id, PostgreSQL refuses to start. Nothing serves our port, so check
  // whether the lock belongs to a server on another port before setting it aside.
  const lock = readLockFile(dataDir);
  if (lock) {
    if (lock.port && lock.port !== port && (await portOpen(lock.port))) {
      fail(
        `This data directory is already used by a PostgreSQL on port ${lock.port} (PID ${lock.pid}), but DATABASE_URL/DEV_DB_PORT expect port ${port}.`,
        `Set DEV_DB_PORT="${lock.port}" and use port ${lock.port} in DATABASE_URL, or stop that server first.`,
      );
    }
    const aside = `${lock.file}.stale-${Date.now()}`;
    renameSync(lock.file, aside);
    log(`Set aside a stale lock file from an unclean shutdown (${path.basename(aside)}).`);
  }

  log(`Starting PostgreSQL on port ${port}…`);
  const start = pgCtl(pg_ctl, ['start', '-D', dataDir, '-o', `-p ${port}`, '-l', logFile, '-w', '-t', '90']);
  if (start.status !== 0) {
    fail(`PostgreSQL did not start: ${start.output}`, `Last lines of ${path.relative(root, logFile)}:\n${tailLog(logFile)}`);
  }
  state.started = true;

  const ready = await waitForQueries(adminUrl.href, 60);
  if (!ready?.ok) fail(`PostgreSQL started but does not answer queries: ${explainDbError(ready ?? {}, url)}`, `See ${path.relative(root, logFile)}:\n${tailLog(logFile)}`);

  // Create the application database if it does not exist (never touches an existing one).
  const exists = await query(adminUrl.href, 'SELECT 1 FROM pg_database WHERE datname = $1', [database]);
  if (exists.ok && !exists.rows.length) {
    const created = await query(adminUrl.href, `CREATE DATABASE "${database.replace(/"/g, '""')}" ENCODING 'UTF8' TEMPLATE template0`);
    if (!created.ok) fail(`Could not create database "${database}": ${created.message}`);
    ok(`Created the empty database "${database}".`);
  }
  ok(`PostgreSQL is ready on port ${port} (log: ${path.relative(root, logFile)}).`);
  return state;
}

function stopLocalDatabase(state) {
  if (!state?.started || keepDb) {
    if (state?.started && keepDb) log('--keep-db: the database keeps running.');
    return;
  }
  log('Stopping PostgreSQL (fast shutdown)…');
  const stop = pgCtl(state.pg_ctl, ['stop', '-D', state.dataDir, '-m', 'fast', '-w', '-t', '60']);
  if (stop.status === 0) ok('Database stopped cleanly.');
  else if (/no server running|PID file .* does not exist/i.test(stop.output)) ok('Database already stopped.');
  else warn(`Database stop reported: ${stop.output}`);
}

// ── 3. Schema and data ───────────────────────────────────────────────────────
async function checkSchema(url, managed, schemaOnly = false) {
  const migrationsOnDisk = readdirSync('prisma/migrations', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  const table = await query(url.href, `SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS present`);
  if (!table.ok) fail(`Cannot read the database: ${explainDbError(table, url)}`);
  let applied = [];
  if (table.rows[0].present) {
    const rows = await query(url.href, 'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL');
    applied = rows.ok ? rows.rows.map((r) => r.migration_name) : [];
  }
  const pending = migrationsOnDisk.filter((m) => !applied.includes(m));
  if (pending.length) {
    if (!managed || checkOnly) {
      warn(`${pending.length} migration(s) not applied to this database: ${pending.join(', ')}. Run \`npx prisma migrate deploy\` against it.`);
    } else {
      log(`Applying ${pending.length} pending migration(s) with \`prisma migrate deploy\` (adds tables/columns, never resets data)…`);
      const run = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], { stdio: 'inherit', env: process.env });
      if (run.status !== 0) fail('`prisma migrate deploy` failed (see the output above).', 'Fix the reported problem, then run `npm run dev` again.');
      ok('Database schema is up to date.');
    }
  } else {
    ok(`Database schema is up to date (${applied.length} migrations).`);
  }
  if (schemaOnly) return;
}

async function findWorkspace(url) {
  const slug = process.env.WORKSPACE_SLUG || 'bamx';
  const ws = await query(url.href, `SELECT id FROM "Workspace" WHERE slug = $1`, [slug]);
  return { slug, id: ws.ok ? ws.rows[0]?.id : undefined };
}

/** The data the site needs: the workspace (stop if missing) and its publications. */
async function checkData(url) {
  const { slug, id } = await findWorkspace(url);
  if (!id) {
    if (initEmpty) {
      warn(`The database has no workspace "${slug}" (--init-empty): run \`npm run db:seed\` in a second terminal, or restore the delivered backup.`);
      return;
    }
    fail(`The database has no workspace "${slug}": it is empty, so the publications and sign-in would be missing.`, SETUP_HINT);
  }
  const counts = await query(url.href, `SELECT (SELECT count(*)::int FROM "Publication" WHERE "workspaceId" = $1 AND status = 'PUBLISHED') AS published, (SELECT count(*)::int FROM "WorkspaceMember" WHERE "workspaceId" = $1) AS members`, [id]);
  if (!counts.ok) fail(`Cannot read the publications: ${counts.message}`);
  const { published, members } = counts.rows[0];
  ok(`Workspace "${slug}": ${published} published publication(s), ${members} member(s).`);
  if (!published) warn('No publication is published: the Digital Publications page will be empty.');
}

/**
 * Every published publication's current PDF and cover must exist in local storage with
 * the recorded size; otherwise the covers/flipbooks would break. Stops with a clear error.
 */
async function checkAssets(url) {
  const provider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
  if (provider !== 'local') return ok(`Storage provider: ${provider} (files are not on this disk; not checked here).`);
  const dir = path.resolve(process.env.STORAGE_LOCAL_DIR || './storage');
  const rows = await query(
    url.href,
    `SELECT p.slug, v."storageKey", v."coverKey", v."fileSize" FROM "Publication" p JOIN "PublicationVersion" v ON v.id = p."currentVersionId" WHERE p.status = 'PUBLISHED' ORDER BY p.slug`,
  );
  if (!rows.ok) fail(`Cannot read the publication files list: ${rows.message}`);
  const missing = [];
  for (const r of rows.rows) {
    const pdf = path.join(dir, ...r.storageKey.split('/'));
    if (!existsSync(pdf)) missing.push(`${r.slug}: PDF ${r.storageKey}`);
    else if (statSync(pdf).size !== r.fileSize) missing.push(`${r.slug}: PDF has the wrong size (damaged or incomplete copy)`);
    if (r.coverKey && !existsSync(path.join(dir, ...r.coverKey.split('/')))) missing.push(`${r.slug}: cover ${r.coverKey}`);
  }
  if (missing.length) {
    if (skipAssetCheck) {
      warn(`${missing.length} publication file(s) missing in ${dir} (--skip-asset-check): ${missing.slice(0, 3).join('; ')}`);
      return;
    }
    fail(
      `${missing.length} publication file(s) are missing in ${dir}:\n    ${missing.slice(0, 6).join('\n    ')}`,
      'Restore the delivered files: `npm run dev -- --restore "<backup folder>"` (copies files/ into storage, never overwrites), ' +
        'or copy <backup folder>\\files\\* into the storage folder. Check STORAGE_LOCAL_DIR in .env. To start anyway: `npm run dev -- --skip-asset-check`.',
    );
  }
  ok(`Publication files present: ${rows.rows.length} PDF(s) with covers in ${path.relative(root, dir) || dir}.`);
}

/**
 * --restore <backup folder>: imports a backup made by scripts/db-backup.mjs into the
 * LOCAL database (insert-only: existing rows are never changed) and copies its files/
 * into local storage (existing files are never overwritten), then verifies everything.
 */
function restoreBackup(url, managed, dir) {
  const backup = path.resolve(dir);
  if (!managed) fail('--restore only works with the local development database (DATABASE_URL on localhost:DEV_DB_PORT).', 'For other databases follow README-HANDOVER.md › Database restoration (manual commands).');
  if (!existsSync(path.join(backup, 'manifest.json'))) fail(`${backup} is not a backup folder (manifest.json missing).`, 'Pass the folder that contains manifest.json, Publication.json, … and files/.');
  log(`Restoring ${backup} into the local database (insert-only, nothing is overwritten)…`);
  const run = spawnSync(process.execPath, ['scripts/db-restore.mjs', backup, '--with-uploads'], { stdio: 'inherit', env: { ...process.env, RESTORE_DATABASE_URL: url.href } });
  if (run.status !== 0) fail('Restoring the database records failed (see the output above). Nothing was committed.');

  const files = path.join(backup, 'files');
  const provider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
  if (existsSync(files) && provider === 'local') {
    const dest = path.resolve(process.env.STORAGE_LOCAL_DIR || './storage');
    log(`Copying PDF and image files to ${dest} (existing files are kept)…`);
    cpSync(files, dest, { recursive: true, force: false, errorOnExist: false });
  } else if (existsSync(files)) {
    warn(`STORAGE_PROVIDER=${provider}: copy ${files} into that storage with scripts/storage-import.ts (README-HANDOVER.md).`);
  }
  log('Verifying the restored database and files…');
  const verify = spawnSync(process.execPath, ['scripts/verify-data.mjs'], { stdio: 'inherit', env: process.env });
  if (verify.status !== 0) fail('Verification after the restore reported problems (see above).');
  ok('Backup restored and verified.');
}

// ── 4. Next.js ───────────────────────────────────────────────────────────────
async function checkAppPort(port) {
  if (!(await portOpen(port, 'localhost')) && !(await portOpen(port, '127.0.0.1'))) return;
  const health = await fetch(`http://localhost:${port}/api/health`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).catch(() => null);
  if (health?.status) {
    fail(`The app is already running at http://localhost:${port} (another terminal?).`, 'Use that one, or stop it first, or start a second copy with `npm run dev -- --port 3001`.');
  }
  const pid = listenerPid(port);
  const name = processName(pid);
  fail(`Port ${port} is already in use${pid ? ` by PID ${pid}${name ? ` (${name})` : ''}` : ''}.`, `Close that program, or use another port: \`npm run dev -- --port 3001\`.`);
}

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  else child.kill('SIGTERM');
}

// ── Main ─────────────────────────────────────────────────────────────────────
let db;
let next;
let shuttingDown = false;
let monitor;

function shutdown(code, reason) {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(monitor);
  if (reason) log(reason);
  if (next && next.exitCode === null) {
    log('Stopping Next.js…');
    killTree(next);
  }
  try {
    stopLocalDatabase(db);
  } finally {
    process.exit(code);
  }
}

try {
  log(`BAMX Marketing Hub — ${checkOnly ? 'startup diagnosis (nothing is started or changed)' : 'starting the database and the app'}`);
  const url = preflight();
  ok(`Node.js ${process.versions.node}, dependencies installed, environment loaded.`);

  const devDbPort = Number(process.env.DEV_DB_PORT || 54329);
  const localHosts = ['localhost', '127.0.0.1', '[::1]', '::1'];
  const managed = localHosts.includes(url.hostname) && Number(url.port || 5432) === devDbPort && !args.includes('--no-db');

  if (managed) {
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(signal, () => shutdown(0, `${signal} received.`));
    db = await manageLocalDatabase(url, devDbPort);
    if (db.unhealthy) process.exit(1);
  } else {
    log(`DATABASE_URL points to ${safeUrl(url)} — not managed by this script (only checked).`);
    if (!localHosts.includes(url.hostname)) {
      warn('This is a REMOTE database. Local development normally uses the local one (see .env.example). Make sure this is not production.');
    }
    const ready = await waitForQueries(url.href, 30);
    if (!ready?.ok) {
      fail(`The database is not reachable: ${explainDbError(ready ?? {}, url)}`, localHosts.includes(url.hostname) ? 'Start that PostgreSQL server, or use the bundled one: DATABASE_URL="postgresql://bamx:bamx@localhost:54329/bamx_publications".' : 'Check DATABASE_URL, the network/firewall and that the server is running.');
    }
    ok('Database is reachable.');
  }

  if (!(managed && checkOnly && !(await portOpen(devDbPort)))) {
    await checkSchema(url, managed, true);
    // Restore: always with an explicit --restore (insert-only, safe to repeat);
    // from DEV_DB_RESTORE_FROM only while the database has no workspace yet.
    const source = explicitRestore || (!(await findWorkspace(url)).id ? process.env.DEV_DB_RESTORE_FROM : undefined);
    if (source && !checkOnly) restoreBackup(url, managed, source);
    await checkData(url);
    await checkAssets(url);
  }

  const appPort = Number(argValue('--port') || process.env.PORT || 3000);
  await checkAppPort(appPort);
  if (checkOnly) {
    ok(`App port ${appPort} is free.`);
    log('Diagnosis complete.');
    process.exit(0);
  }

  // Sign-in callbacks and public links use APP_URL / PUBLIC_BASE_URL. When they point at
  // this machine on another port (e.g. the default :3000 while --port 3001 is used),
  // sign-in would redirect to the wrong port, so follow the port actually used.
  for (const name of ['APP_URL', 'PUBLIC_BASE_URL', 'NEXTAUTH_URL']) {
    const value = process.env[name];
    if (!value) continue;
    try {
      const u = new URL(value);
      if (['localhost', '127.0.0.1'].includes(u.hostname) && Number(u.port || 80) !== appPort) {
        u.port = String(appPort);
        process.env[name] = u.origin;
        log(`${name} follows the app port for this run: ${u.origin}`);
      }
    } catch {
      /* not a URL: leave it to the app's own validation */
    }
  }

  log(`Starting Next.js on http://localhost:${appPort} …`);
  next = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'dev', '--port', String(appPort)], { stdio: 'inherit', env: process.env });
  next.on('error', (error) => shutdown(1, `Could not start Next.js: ${error.message}`));
  next.on('exit', (code, signal) => {
    if (!shuttingDown) shutdown(code ?? 1, `Next.js exited (${signal ?? `code ${code}`}).`);
  });

  // Tell the developer immediately if the database dies while the app is running.
  let misses = 0;
  monitor = setInterval(async () => {
    const r = await query(url.href);
    if (r.ok) {
      if (misses >= 2) ok('Database is answering again.');
      misses = 0;
    } else if (++misses === 2) {
      warn(`The database stopped answering (${explainDbError(r, url)}). Pages that read data will fail. Stop with Ctrl+C and run \`npm run dev\` again.`);
    }
  }, 15000);
  monitor.unref();
} catch (error) {
  if (error instanceof StartupError) {
    console.error(`\n${paint('31', '[dev] ERROR:')} ${error.message}`);
    if (error.hint) console.error(`${paint('33', '[dev] What to do:')} ${error.hint}\n`);
  } else {
    console.error(`\n${paint('31', '[dev] Unexpected error:')}`, error);
  }
  if (shuttingDown) process.exit(1);
  shutdown(1);
}
