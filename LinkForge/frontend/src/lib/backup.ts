// Workspace backup: JSON export plus a strict, sanitising importer. Pure logic, unit-tested in Node.
import type { Saved } from './saved.ts';
import { isSafeLogo } from './qrStyle.ts';
import { uid } from './utils.ts';

export const BACKUP_VERSION = 1;
const MAX_ITEMS = 200;
const HEX = /^#[0-9a-fA-F]{3,8}$/;
const inRange = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

export function serializeBackup(items: Saved[]): string {
  return JSON.stringify({ app: 'LinkForge', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), items }, null, 2);
}

function cleanOptions(raw: unknown): Saved['options'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const out: NonNullable<Saved['options']> = {};
  if (typeof o.fg === 'string' && HEX.test(o.fg)) out.fg = o.fg;
  if (typeof o.bg === 'string' && HEX.test(o.bg)) out.bg = o.bg;
  if (oneOf(o.level, ['L', 'M', 'Q', 'H'] as const)) out.level = o.level;
  if (inRange(o.margin, 0, 10)) out.margin = o.margin as number;
  if (inRange(o.size, 100, 2000)) out.size = o.size as number;
  if (oneOf(o.dots, ['Square', 'Rounded', 'Dots'] as const)) out.dots = o.dots;
  if (oneOf(o.eyes, ['Square', 'Rounded', 'Circle'] as const)) out.eyes = o.eyes;
  if (isSafeLogo(o.logo)) out.logo = o.logo;
  if (inRange(o.logoSize, 10, 26)) out.logoSize = o.logoSize as number;
  if (typeof o.format === 'string' && /^[A-Za-z0-9]{2,12}$/.test(o.format)) out.format = o.format;
  if (inRange(o.height, 20, 400)) out.height = o.height as number;
  if (inRange(o.width, 1, 6)) out.width = o.width as number;
  if (typeof o.displayValue === 'boolean') out.displayValue = o.displayValue;
  return Object.keys(out).length ? out : undefined;
}

export type ParsedBackup = { items: Saved[]; skipped: number } | { error: string };

export function parseBackup(text: string): ParsedBackup {
  if (text.length > 8_000_000) return { error: 'That file is too large to be a LinkForge backup.' };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'That file is not valid JSON.' };
  }
  const d = data as { app?: unknown; version?: unknown; items?: unknown };
  if (!d || d.app !== 'LinkForge' || !Array.isArray(d.items)) return { error: 'That does not look like a LinkForge backup file.' };
  if (typeof d.version !== 'number' || d.version > BACKUP_VERSION) return { error: 'This backup was made by a newer version of LinkForge.' };

  const items: Saved[] = [];
  let skipped = 0;
  for (const raw of d.items.slice(0, MAX_ITEMS * 2)) {
    const r = raw as Record<string, unknown> | null;
    if (!r || typeof r.value !== 'string' || !r.value || r.value.length > 2000 || (r.kind !== 'QR' && r.kind !== 'Barcode')) { skipped++; continue; }
    const date = typeof r.date === 'string' && !Number.isNaN(new Date(r.date).getTime()) ? new Date(r.date).toISOString() : new Date().toISOString();
    items.push({
      id: typeof r.id === 'string' && /^[\w-]{1,64}$/.test(r.id) ? r.id : uid(),
      kind: r.kind,
      value: r.value,
      name: typeof r.name === 'string' && r.name ? r.name.slice(0, 80) : `${r.kind} · ${r.value.slice(0, 28)}`,
      date,
      favorite: r.favorite === true,
      options: cleanOptions(r.options),
    });
  }
  return { items, skipped };
}

/** Adds items that are not already present (same id, or same kind and value). Newest first, capped. */
export function mergeSaved(existing: Saved[], incoming: Saved[]): { merged: Saved[]; added: number } {
  const ids = new Set(existing.map((s) => s.id));
  const keys = new Set(existing.map((s) => `${s.kind}\u0000${s.value}`));
  const fresh: Saved[] = [];
  for (const item of incoming) {
    const key = `${item.kind}\u0000${item.value}`;
    if (ids.has(item.id) || keys.has(key)) continue;
    ids.add(item.id);
    keys.add(key);
    fresh.push(item);
  }
  const merged = [...existing, ...fresh].sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_ITEMS);
  return { merged, added: Math.min(fresh.length, Math.max(0, MAX_ITEMS - existing.length)) };
}
