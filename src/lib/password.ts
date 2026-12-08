// Password hashing for the optional administrator password sign-in.
// Format: scrypt$<N>$<salt base64url>$<hash base64url> — generate one with
// `node scripts/hash-password.mjs` (same algorithm, no dependencies).
import { scryptSync, timingSafeEqual } from 'node:crypto';

const KEY_LENGTH = 64;

export function verifyPassword(password: string, stored: string) {
  const [scheme, cost, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !cost || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const actual = scryptSync(password, Buffer.from(salt, 'base64url'), expected.length || KEY_LENGTH, {
    N: Number(cost),
    maxmem: 256 * 1024 * 1024,
  });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
