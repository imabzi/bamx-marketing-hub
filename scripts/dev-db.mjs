// Local development PostgreSQL without Docker or a system install.
// Starts a real PostgreSQL server (binaries from the `embedded-postgres` dev
// dependency) with its data in ./.dev-db. Production uses any PostgreSQL via
// DATABASE_URL — this script is never used there.
//
//   npm run db:dev        # keep running in its own terminal
//
// Matching .env entry:
//   DATABASE_URL="postgresql://bamx:bamx@localhost:54329/bamx_publications"
import { existsSync, renameSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const dataDir = path.resolve('.dev-db');
const port = Number(process.env.DEV_DB_PORT ?? 54329);
const database = 'bamx_publications';

const portInUse = () =>
  new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1');
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => resolve(false));
  });

if (await portInUse()) {
  console.log(`[dev-db] PostgreSQL is already running on port ${port} — nothing to do.`);
  process.exit(0);
}

// A PostgreSQL that was killed (not stopped) leaves postmaster.pid behind. If the
// OS later reuses that process id, PostgreSQL refuses to start ("lock file
// already exists"). Nothing is serving the port, so the lock is stale: set it aside.
const lockFile = path.join(dataDir, 'postmaster.pid');
if (existsSync(lockFile)) {
  const aside = `${lockFile}.stale-${Date.now()}`;
  renameSync(lockFile, aside);
  console.log(`[dev-db] Removed a stale lock file from an unclean shutdown (kept as ${path.basename(aside)}).`);
}

// Loaded only now: it registers exit hooks as soon as it is imported.
const { default: EmbeddedPostgres } = await import('embedded-postgres');

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'bamx',
  password: 'bamx',
  port,
  persistent: true,
  // Always UTF-8: on Windows initdb would otherwise use the system code page
  // (e.g. WIN1252), which cannot store Arabic or other non-Latin text.
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => {},
});

const firstRun = !existsSync(path.join(dataDir, 'PG_VERSION'));
if (firstRun) await pg.initialise();
await pg.start();
if (firstRun) await pg.createDatabase(database);

const client = pg.getPgClient(database);
await client.connect();
const { rows } = await client.query('SHOW server_encoding');
await client.end();
if (rows[0]?.server_encoding !== 'UTF8') {
  console.warn(`[dev-db] WARNING: this database uses ${rows[0]?.server_encoding}, not UTF8 — non-Latin text (e.g. Arabic file names) will fail.`);
  console.warn('[dev-db] Fix: stop this script, delete ./.dev-db, start again, then run `npx prisma migrate deploy` and `npm run db:seed`.');
}

console.log(`[dev-db] PostgreSQL ready: postgresql://bamx:bamx@localhost:${port}/${database} (${rows[0]?.server_encoding})`);
console.log('[dev-db] Press Ctrl+C to stop.');

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
