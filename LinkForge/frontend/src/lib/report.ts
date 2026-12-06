import { API_BASE } from './api.ts';

const seen = new Set<string>();
let sent = 0;

/** Sends a client error to /api/report (Vercel Logs + optional webhook). Deduplicated and capped; never throws. */
export function reportError(kind: string, error: unknown): void {
  try {
    const e = error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Unknown error');
    const message = e.message || 'Unknown error';
    if (/ResizeObserver loop/.test(message) || seen.has(message) || sent >= 10) return;
    seen.add(message);
    sent++;
    void fetch(`${API_BASE}/api/report`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, message, stack: e.stack, page: window.location.hash || '/' }),
    }).catch(() => undefined);
  } catch {
    /* reporting must never break the app */
  }
}

export function installErrorReporting(): void {
  window.addEventListener('error', (ev) => reportError('error', ev.error ?? ev.message));
  window.addEventListener('unhandledrejection', (ev) => reportError('promise', ev.reason));
}
