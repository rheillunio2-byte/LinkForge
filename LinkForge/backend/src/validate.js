// Input validation shared by every API handler. Pure functions, no I/O.
export const RESERVED_ALIASES = new Set(['api', 'assets', 'favicon', 'robots', 'index', 'unlock', 'admin', 'static']);
const ALIAS_RE = /^[a-zA-Z0-9_-]{3,40}$/;
const OWNER_RE = /^[A-Za-z0-9_-]{16,128}$/;

export function validDestination(raw) {
  if (typeof raw !== 'string' || raw.length > 2048) return false;
  try {
    const u = new URL(raw);
    return ['http:', 'https:'].includes(u.protocol) && !!u.hostname && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** Returns an error string, or null when the alias is acceptable. */
export function aliasError(alias) {
  if (typeof alias !== 'string' || !ALIAS_RE.test(alias)) {
    return 'Aliases must be 3–40 characters using letters, numbers, hyphens or underscores.';
  }
  if (RESERVED_ALIASES.has(alias.toLowerCase())) return 'That alias is reserved. Try another one.';
  return null;
}

/** Accepts an ISO timestamp (or a legacy YYYY-MM-DD, treated as end of that UTC day). */
export function parseExpiry(value, now = Date.now()) {
  if (value === undefined || value === null || value === '') return { value: null };
  if (typeof value !== 'string') return { error: 'Expiration must be a valid future date.' };
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T23:59:59.999Z`) : new Date(value);
  if (Number.isNaN(date.getTime()) || date.getTime() <= now) return { error: 'Expiration must be a valid future date.' };
  return { value: date.toISOString() };
}

export function passwordError(password) {
  if (typeof password !== 'string' || password.length < 6 || password.length > 100) {
    return 'A link password must be between 6 and 100 characters.';
  }
  return null;
}

export function validOwnerKey(key) {
  return typeof key === 'string' && OWNER_RE.test(key);
}

export function isExpired(link, now = Date.now()) {
  return !!link.expiresAt && new Date(link.expiresAt).getTime() <= now;
}
