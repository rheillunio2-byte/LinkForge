// Optional GitHub sign-in with stateless, HMAC-signed session cookies (no database, no dependencies).
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'lf_session';
export const STATE_COOKIE = 'lf_oauth';
const SESSION_DAYS = 30;

export const authConfigured = (env) => !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && env.SESSION_SECRET && env.SESSION_SECRET.length >= 32);

const b64 = (s) => Buffer.from(s).toString('base64url');
const mac = (data, secret) => createHmac('sha256', secret).update(data).digest('base64url');

export function signSession(user, secret, now = Date.now()) {
  const payload = b64(JSON.stringify({ sub: String(user.sub), login: user.login, name: user.name || user.login, exp: now + SESSION_DAYS * 86_400_000 }));
  return `${payload}.${mac(payload, secret)}`;
}

export function verifySession(token, secret, now = Date.now()) {
  if (!token || !secret || typeof token !== 'string') return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = Buffer.from(mac(payload, secret));
  const actual = Buffer.from(sig);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.exp > now && data.sub ? data : null;
  } catch {
    return null;
  }
}

export function getCookie(req, name) {
  const header = req.headers?.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

export function cookie(name, value, { secure, maxAgeSec }) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}; Max-Age=${maxAgeSec}`;
}

export const newState = () => randomBytes(16).toString('hex');
