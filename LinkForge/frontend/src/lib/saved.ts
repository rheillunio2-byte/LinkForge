import { useCallback, useEffect, useState } from 'react';
import { safeStorage, uid } from './utils.ts';
import { mergeSaved } from './backup.ts';
import type { DotStyle, EyeStyle } from './qrStyle.ts';

export type AssetKind = 'QR' | 'Barcode';
export type QrOptions = { fg: string; bg: string; level: 'L' | 'M' | 'Q' | 'H'; margin: number; size: number; dots: DotStyle; eyes: EyeStyle; logo: string; logoSize: number };
export type BarcodeOptions = { format: string; fg: string; bg: string; height: number; width: number; displayValue: boolean };

export type Saved = {
  id: string;
  name: string;
  kind: AssetKind;
  value: string;
  date: string;
  favorite: boolean;
  options?: Partial<QrOptions> & Partial<BarcodeOptions>;
};

const KEY = 'linkforge-items';
const MAX_ITEMS = 200;

function read(): Saved[] {
  try {
    const parsed = JSON.parse(safeStorage.get(KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.value === 'string')
      .map((x) => ({ ...x, kind: x.kind === 'Barcode' ? 'Barcode' : 'QR', favorite: !!x.favorite, date: x.date || new Date().toISOString() }));
  } catch {
    return [];
  }
}

export function clearSaved(): void {
  safeStorage.remove(KEY);
}

export function useSaved() {
  const [saved, setSaved] = useState<Saved[]>(read);
  useEffect(() => {
    safeStorage.set(KEY, JSON.stringify(saved));
  }, [saved]);

  const add = useCallback((kind: AssetKind, value: string, options?: Saved['options']) => {
    setSaved((prev) => [{ id: uid(), name: `${kind} · ${value.length > 28 ? value.slice(0, 27) + '…' : value}`, kind, value, date: new Date().toISOString(), favorite: false, options }, ...prev].slice(0, MAX_ITEMS));
  }, []);
  const remove = useCallback((id: string) => setSaved((prev) => prev.filter((x) => x.id !== id)), []);
  const toggleFavorite = useCallback((id: string) => setSaved((prev) => prev.map((x) => (x.id === id ? { ...x, favorite: !x.favorite } : x))), []);
  const clear = useCallback(() => setSaved([]), []);
  /** Merges backup items (skipping duplicates) and returns how many were added. */
  const importItems = useCallback((incoming: Saved[]) => {
    const { merged, added } = mergeSaved(saved, incoming);
    setSaved(merged);
    return added;
  }, [saved]);
  return { saved, add, remove, toggleFavorite, clear, importItems };
}

export type SavedApi = ReturnType<typeof useSaved>;
