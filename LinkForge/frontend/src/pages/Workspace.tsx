import { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, Barcode as BarcodeIcon, Copy, Folder, Heart, QrCode, Search } from 'lucide-react';
import { ConfirmButton, EmptyState, PageHeading, Segmented } from '../components/ui';
import { useToast } from '../components/toast';
import { renderBarcode } from '../lib/barcode';
import { renderQr } from '../lib/qrRender';
import type { Saved, SavedApi } from '../lib/saved';
import { copyText, download, formatDate, truncate } from '../lib/utils';

const FILTERS = ['All', 'QR', 'Barcode', 'Favorites'] as const;
type Filter = (typeof FILTERS)[number];

/** Re-renders a saved asset from its stored value and options. */
function useAssetImage(item: Saved, size: number) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    const o = item.options ?? {};
    if (item.kind === 'QR') {
      renderQr(item.value, { size, margin: o.margin ?? 2, fg: o.fg ?? '#111310', bg: o.bg ?? '#ffffff', level: o.level ?? 'M', dots: o.dots, eyes: o.eyes, logo: o.logo, logoSize: o.logoSize })
        .then((d) => live && setSrc(d.png))
        .catch(() => live && setSrc(''));
    } else {
      const canvas = document.createElement('canvas');
      const err = renderBarcode(canvas, item.value, o.format ?? 'CODE128', { fg: o.fg, bg: o.bg, height: o.height ?? 90, width: o.width ?? 2, displayValue: o.displayValue ?? true });
      setSrc(err ? '' : canvas.toDataURL('image/png'));
    }
    return () => { live = false; };
  }, [item, size]);
  return src;
}

function AssetCard({ item, saved }: { item: Saved; saved: SavedApi }) {
  const notify = useToast();
  const thumb = useAssetImage(item, 220);
  const buildFull = async (): Promise<string> => {
    const o = item.options ?? {};
    if (item.kind === 'QR') return (await renderQr(item.value, { size: Math.max(o.size ?? 480, 480), margin: o.margin ?? 3, fg: o.fg ?? '#111310', bg: o.bg ?? '#ffffff', level: o.level ?? 'M', dots: o.dots, eyes: o.eyes, logo: o.logo, logoSize: o.logoSize })).png;
    const canvas = document.createElement('canvas');
    renderBarcode(canvas, item.value, o.format ?? 'CODE128', { fg: o.fg, bg: o.bg, height: o.height ?? 110, width: o.width ?? 2, displayValue: o.displayValue ?? true });
    return canvas.toDataURL('image/png');
  };
  return (
    <article className="asset">
      <div className="asset-thumb">
        {thumb ? <img src={thumb} alt={`${item.kind} for ${truncate(item.value, 40)}`} loading="lazy" /> : item.kind === 'QR' ? <QrCode size={34} /> : <BarcodeIcon size={34} />}
        <button className={`fav ${item.favorite ? 'on' : ''}`} onClick={() => saved.toggleFavorite(item.id)} aria-pressed={item.favorite} aria-label={item.favorite ? 'Remove from favorites' : 'Add to favorites'}>
          <Heart size={15} fill={item.favorite ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="asset-body">
        <b title={item.value}>{truncate(item.value, 46)}</b>
        <small>{item.kind === 'Barcode' ? item.options?.format ?? 'Barcode' : 'QR code'} · {formatDate(item.date)}</small>
      </div>
      <div className="asset-actions">
        <button className="icon-action" title="Copy value" aria-label="Copy value" onClick={async () => { const ok = await copyText(item.value); notify(ok ? 'Value copied.' : 'Copy failed.', ok ? 'success' : 'error'); }}><Copy size={15} /></button>
        <button className="icon-action" title="Download PNG" aria-label="Download PNG" onClick={async () => { const url = await buildFull(); if (url) { download(url, `linkforge-${item.kind.toLowerCase()}-${item.id.slice(0, 6)}.png`); notify('PNG downloaded.'); } }}><ArrowDownToLine size={15} /></button>
        <ConfirmButton label="Remove asset" confirmLabel="Remove?" onConfirm={() => { saved.remove(item.id); notify('Asset removed.'); }} />
      </div>
    </article>
  );
}

export default function Workspace({ saved }: { saved: SavedApi }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return saved.saved
      .filter((s) => (filter === 'All' ? true : filter === 'Favorites' ? s.favorite : s.kind === filter))
      .filter((s) => !q || `${s.name} ${s.value} ${s.kind}`.toLowerCase().includes(q))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite));
  }, [saved.saved, query, filter]);

  return (
    <>
      <PageHeading eyebrow="MANAGE / LIBRARY" title="My Workspace" desc="Everything you saved, in one place. Stored privately in this browser." />
      <div className="toolbar">
        <div className="search"><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your assets…" aria-label="Search assets" /></div>
        <Segmented label="Filter" value={filter} options={FILTERS} onChange={setFilter} />
        <span className="muted mono">{items.length} ITEM{items.length === 1 ? '' : 'S'}</span>
      </div>
      {items.length === 0 ? (
        <EmptyState
          icon={<Folder size={28} />}
          title={saved.saved.length ? 'No matching assets' : 'Nothing saved yet'}
          text={saved.saved.length ? 'Try another search or filter.' : 'Generate a QR code or barcode and press Save to build your library.'}
          action={saved.saved.length ? <button className="btn btn-secondary" onClick={() => { setQuery(''); setFilter('All'); }}>Clear filters</button> : <a className="btn btn-primary" href="#/qr">Open QR Studio</a>}
        />
      ) : (
        <div className="asset-grid">{items.map((s) => <AssetCard key={s.id} item={s} saved={saved} />)}</div>
      )}
    </>
  );
}
