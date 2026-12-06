// Small helpers over Node's plain req/res so the same handlers run on Vercel and in the local dev server.
export const OWNER_HEADER = 'x-linkforge-owner';

export function getHeader(req, name) {
  const v = req.headers?.[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
}

export function getClientIp(req) {
  const fwd = String(getHeader(req, 'x-forwarded-for') || '').split(',')[0].trim();
  return fwd || req.socket?.remoteAddress || 'unknown';
}

export function getBaseUrl(req, env) {
  if (env.BASE_URL) return env.BASE_URL.replace(/\/$/, '');
  const host = getHeader(req, 'x-forwarded-host') || getHeader(req, 'host') || 'localhost:4000';
  const proto = getHeader(req, 'x-forwarded-proto')?.split(',')[0] || (/^localhost|^127\./.test(host) ? 'http' : 'https');
  return `${proto}://${host}`;
}

/** Reads a query/path parameter regardless of how the platform exposes it. */
export function getParam(req, name) {
  if (req.query && req.query[name] !== undefined) return String(Array.isArray(req.query[name]) ? req.query[name][0] : req.query[name]);
  try {
    return new URL(req.url, 'http://local').searchParams.get(name);
  } catch {
    return null;
  }
}

export async function readBody(req, maxBytes = 32 * 1024) {
  if (req.body !== undefined && req.body !== null && req.body !== '') {
    if (Buffer.isBuffer(req.body)) return parseBody(req.body.toString('utf8'), getHeader(req, 'content-type'));
    if (typeof req.body === 'string') return parseBody(req.body, getHeader(req, 'content-type'));
    return req.body;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw Object.assign(new Error('Request body too large.'), { status: 413 });
    chunks.push(chunk);
  }
  return parseBody(Buffer.concat(chunks).toString('utf8'), getHeader(req, 'content-type'));
}

function parseBody(text, contentType = '') {
  if (!text) return {};
  try {
    if (contentType.includes('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(text));
    return JSON.parse(text);
  } catch {
    throw Object.assign(new Error('Request body could not be parsed.'), { status: 400 });
  }
}

const SECURITY = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' };

export function sendJson(res, status, body) {
  res.statusCode = status;
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export function sendHtml(res, status, html) {
  res.statusCode = status;
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  res.setHeader('X-Frame-Options', 'DENY');
  res.end(html);
}

export function redirect(res, status, location) {
  res.statusCode = status;
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
  res.setHeader('Location', location);
  res.end();
}

export function applyCors(req, res, env) {
  const origins = String(env.FRONTEND_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  const origin = getHeader(req, 'origin');
  if (origin && origins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', `Content-Type, ${OWNER_HEADER}`);
  }
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}
