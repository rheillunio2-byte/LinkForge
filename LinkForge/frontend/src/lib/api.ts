import { safeStorage } from './utils.ts';

export type ShortLink = {
  id: string;
  alias: string;
  url: string;
  shortUrl: string;
  createdAt: string;
  expiresAt: string | null;
  clicks: number;
  lastClickedAt: string | null;
  /** Clicks per day for the last 7 days, oldest first. */
  activity: number[];
  passwordProtected: boolean;
  expired: boolean;
};

export type Health = { ok: boolean; storage: 'redis' | 'file' | 'memory'; persistent: boolean };

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// Empty = same origin (Vercel, and the Vite dev proxy). Set VITE_API_URL only if the API is hosted elsewhere.
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
export const API_BASE = BASE;
const OWNER_STORAGE_KEY = 'linkforge-owner';
const OWNER_RE = /^[A-Za-z0-9_-]{16,128}$/;

export function isValidOwnerKey(key: string): boolean {
  return OWNER_RE.test(key);
}

/** The workspace key identifies this browser's links to the API (there are no accounts). */
export function getOwnerKey(): string {
  const existing = safeStorage.get(OWNER_STORAGE_KEY);
  if (existing && isValidOwnerKey(existing)) return existing;
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  safeStorage.set(OWNER_STORAGE_KEY, key);
  return key;
}

export function setOwnerKey(key: string): void {
  safeStorage.set(OWNER_STORAGE_KEY, key);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', 'X-LinkForge-Owner': getOwnerKey(), ...init.headers },
    });
  } catch {
    throw new ApiError('Cannot reach the LinkForge API. Check your connection and try again.', 0);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON response (for example an HTML error page) */
  }
  if (!res.ok) {
    const message = (data as { error?: string } | null)?.error;
    throw new ApiError(message || (res.status === 404 ? 'The API is not available at this address.' : `Request failed (${res.status}).`), res.status);
  }
  if (data === null) throw new ApiError('The API returned an unexpected response.', res.status);
  return data as T;
}

export type Session = { configured: boolean; user: { login: string; name: string } | null };

export const api = {
  session: () => request<Session>('/api/auth/session'),
  claim: async () => (await request<{ moved: number }>('/api/auth/claim', { method: 'POST' })).moved,
  logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
  health: () => request<Health>('/api/health'),
  list: async () => (await request<{ links: ShortLink[] }>('/api/links')).links,
  create: async (body: { url: string; alias?: string; expiresAt?: string; password?: string }) =>
    (await request<{ link: ShortLink }>('/api/links', { method: 'POST', body: JSON.stringify(body) })).link,
  update: async (id: string, body: { url?: string; expiresAt?: string | null; password?: string; removePassword?: boolean }) =>
    (await request<{ link: ShortLink }>(`/api/links/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) })).link,
  remove: (id: string) => request<{ ok: true }>(`/api/links/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
