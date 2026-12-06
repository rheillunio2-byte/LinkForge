// Password hashing with Node's built-in scrypt (no native addons, works on Vercel and Windows).
// Hashes created by the original bcryptjs-based version ($2a/$2b) are still verified.
import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEYLEN = 64;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, KEYLEN);
  return `scrypt:${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  if (stored.startsWith('scrypt:')) {
    const [, saltHex, keyHex] = stored.split(':');
    if (!saltHex || !keyHex) return false;
    const expected = Buffer.from(keyHex, 'hex');
    const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
  if (stored.startsWith('$2')) {
    try {
      const bcrypt = (await import('bcryptjs')).default;
      return await bcrypt.compare(password, stored);
    } catch {
      return false; // legacy hash but bcryptjs is not installed
    }
  }
  return false;
}
