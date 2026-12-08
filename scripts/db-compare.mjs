// Compares two databases table by table (row count + a fingerprint of every
// row's full content). Read-only. Used to prove a restore/migration is exact.
//   node scripts/db-compare.mjs "<source url>" "<target url>"
import pg from 'pg';

const [sourceUrl, targetUrl] = process.argv.slice(2);
if (!sourceUrl || !targetUrl) throw new Error('Usage: node scripts/db-compare.mjs <source url> <target url>');
const TABLES = ['Workspace', 'User', 'WorkspaceMember', 'Collection', 'Podcast', 'SocialPost', 'Publication', 'PublicationVersion', 'ActivityLog', 'AnalyticsEvent'];

async function fingerprint(url) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const result = {};
  for (const table of TABLES) {
    const { rows } = await client.query(`SELECT count(*)::int AS n, md5(coalesce(string_agg(t::text, '|' ORDER BY t.id), '')) AS h FROM "${table}" t`);
    result[table] = rows[0];
  }
  await client.end();
  return result;
}

const [a, b] = await Promise.all([fingerprint(sourceUrl), fingerprint(targetUrl)]);
let differences = 0;
for (const table of TABLES) {
  const same = a[table].h === b[table].h;
  if (!same) differences++;
  console.log(`${table.padEnd(20)} source ${String(a[table].n).padStart(4)}  target ${String(b[table].n).padStart(4)}  ${same ? 'identical' : 'DIFFERENT'}`);
}
process.exit(differences ? 1 : 0);
