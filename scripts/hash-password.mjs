// Creates the value for ADMIN_PASSWORD_HASH (administrator password sign-in).
//   node scripts/hash-password.mjs                 # generates a strong password and prints password + hash
//   node scripts/hash-password.mjs "<password>"    # hashes your own password (min. 12 characters)
//   node scripts/hash-password.mjs --out <file>    # writes both to a file instead of the terminal
// Store only the HASH in Vercel (`vercel env add ADMIN_PASSWORD_HASH production`);
// give the password to the administrator through a password manager.
import { randomBytes, scryptSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const outFile = outIndex >= 0 ? args.splice(outIndex, 2)[1] : null;

const N = 2 ** 15;
const generated = !args[0];
const password = args[0] || randomBytes(18).toString('base64url');
if (password.length < 12) throw new Error('Use at least 12 characters.');
const salt = randomBytes(16);
const hash = scryptSync(password, salt, 64, { N, maxmem: 256 * 1024 * 1024 });
const value = ['scrypt', N, salt.toString('base64url'), hash.toString('base64url')].join('$');

const lines = [
  ...(generated ? [`password=${password}`] : []),
  `ADMIN_PASSWORD_HASH=${value}`,
  '# Same value for a .env file read by Next.js (every "$" escaped, otherwise the value is cut at the first "$"):',
  `# ADMIN_PASSWORD_HASH=${value.replaceAll('$', '\\$')}`,
];
if (outFile) {
  writeFileSync(outFile, `${lines.join('\n')}\n`, { mode: 0o600 });
  console.log(`[hash-password] written to ${outFile}`);
} else {
  console.log(lines.join('\n'));
}
