import { useEffect, useState } from 'react';

export const PAGES = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'qr', label: 'QR Studio' },
  { id: 'barcode', label: 'Barcode Studio' },
  { id: 'links', label: 'Short Links' },
  { id: 'bulk', label: 'Bulk Tools' },
  { id: 'workspace', label: 'My Workspace' },
  { id: 'settings', label: 'Settings' },
  { id: 'about', label: 'About' },
] as const;

export type PageId = (typeof PAGES)[number]['id'];

function fromHash(): PageId {
  const id = window.location.hash.replace(/^#\/?/, '').split(/[?/]/)[0];
  return PAGES.find((p) => p.id === id)?.id ?? 'dashboard';
}

/** Hash-based routing: deep links and the back button work with no server configuration. */
export function usePage(): [PageId, (p: PageId) => void] {
  const [page, setPage] = useState<PageId>(fromHash);
  useEffect(() => {
    const onChange = () => {
      setPage(fromHash());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  useEffect(() => {
    const label = PAGES.find((p) => p.id === page)?.label;
    document.title = page === 'dashboard' || !label ? 'LinkForge — QR codes, barcodes & short links' : `${label} · LinkForge`;
  }, [page]);
  return [page, (p) => { window.location.hash = `/${p}`; }];
}
