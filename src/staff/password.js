// Salted scrypt hashes, "scrypt:<salt>:<key>" in base64url (research R2). Used by setup and sign-in.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;
const SHAPE = /^scrypt:([A-Za-z0-9_-]{22}):([A-Za-z0-9_-]{86})$/;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, KEY_LENGTH);
  return `scrypt:${salt.toString('base64url')}:${key.toString('base64url')}`;
}

export async function checkPassword(password, stored) {
  const m = SHAPE.exec(stored ?? '');
  if (!m) return false;
  const key = await scryptAsync(password, Buffer.from(m[1], 'base64url'), KEY_LENGTH);
  return timingSafeEqual(key, Buffer.from(m[2], 'base64url'));
}
