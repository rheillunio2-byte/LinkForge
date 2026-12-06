// Pure, dependency-free helpers (unit-tested with `node --test`). Keep browser APIs out of this file.

export const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;

/** "example.com/page" → "https://example.com/page". Leaves anything with a scheme untouched. */
export function normalizeUrl(input: string): string {
  const value = input.trim();
  if (/^localhost(:\d+)?([/?#]|$)/.test(value)) return `https://${value}`;
  if (!value || SCHEME_RE.test(value) || value.startsWith('//')) return value;
  return /^[^\s/]+\.[^\s/]{2,}([/?#]|$)/.test(value) ? `https://${value}` : value;
}

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname && !u.username && !u.password;
  } catch {
    return false;
  }
}

export function aliasError(alias: string): string | null {
  if (!alias) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(alias)) return 'Use letters, numbers, hyphens or underscores only.';
  if (alias.length < 3 || alias.length > 40) return 'Aliases must be 3–40 characters.';
  if (['api', 'assets', 'favicon', 'robots', 'index', 'unlock', 'admin', 'static'].includes(alias.toLowerCase())) return 'That alias is reserved.';
  return null;
}

export function passwordError(password: string): string | null {
  if (!password) return null;
  return password.length < 6 ? 'Use at least 6 characters.' : password.length > 100 ? 'Use 100 characters or fewer.' : null;
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export function isPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return /^[+\d\s().-]+$/.test(value.trim()) && digits.length >= 5 && digits.length <= 15;
}

const escapeWifi = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');

export type WifiSecurity = 'WPA' | 'WEP' | 'nopass';

/** Standard WIFI: payload with the special characters (\ ; , : ") escaped so scanners read it correctly. */
export function wifiPayload(ssid: string, password: string, security: WifiSecurity, hidden = false): string {
  const parts = [`T:${security}`, `S:${escapeWifi(ssid)}`];
  if (security !== 'nopass') parts.push(`P:${escapeWifi(password)}`);
  if (hidden) parts.push('H:true');
  return `WIFI:${parts.join(';')};;`;
}

export const mailtoPayload = (email: string) => `mailto:${email.trim()}`;
export const telPayload = (phone: string) => `tel:${phone.trim().replace(/[\s().-]/g, '')}`;

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Returns a scan-reliability warning for a QR colour pair, or null when it is fine. */
export function qrColorWarning(fg: string, bg: string): string | null {
  if (luminance(fg) > luminance(bg)) return 'Light-on-dark codes are rejected by many scanners. Use a darker foreground.';
  if (contrastRatio(fg, bg) < 3) return 'Low contrast — this code may be hard to scan. Pick a darker foreground or lighter background.';
  return null;
}

export const BARCODE_FORMATS: { value: string; label: string; hint: string }[] = [
  { value: 'CODE128', label: 'Code 128', hint: 'Any text or numbers. Best general-purpose choice.' },
  { value: 'CODE39', label: 'Code 39', hint: 'Capital letters, digits and - . $ / + % space.' },
  { value: 'EAN13', label: 'EAN-13', hint: '12 or 13 digits (check digit is added for you).' },
  { value: 'EAN8', label: 'EAN-8', hint: '7 or 8 digits.' },
  { value: 'UPC', label: 'UPC-A', hint: '11 or 12 digits.' },
  { value: 'ITF', label: 'ITF', hint: 'An even number of digits.' },
  { value: 'ITF14', label: 'ITF-14', hint: '13 or 14 digits.' },
  { value: 'codabar', label: 'Codabar', hint: 'Digits and - $ : / . + (optionally wrapped in A–D).' },
  { value: 'MSI', label: 'MSI', hint: 'Digits only.' },
];

export function formatHint(format: string): string {
  return BARCODE_FORMATS.find((f) => f.value === format)?.hint ?? '';
}

/** Parses pasted/imported text into unique-per-line values, capped at `max`. */
export function parseBatch(raw: string, max = 100): { values: string[]; truncated: number } {
  const all = raw.split(/[\r\n;]+/).map((x) => x.trim()).filter(Boolean);
  return { values: all.slice(0, max), truncated: Math.max(0, all.length - max) };
}

export function endOfLocalDayIso(dateStr: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return undefined;
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999).toISOString();
}
