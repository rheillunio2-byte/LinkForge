import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Barcode as BarcodeIcon, Grid2X2, History, Link2, QrCode } from 'lucide-react';
import { api } from '../lib/api';
import type { SavedApi } from '../lib/saved';
import type { PageId } from '../lib/nav';
import { formatDate, truncate } from '../lib/utils';

type Tool = { id: PageId; icon: ReactNode; num: string; title: string; desc: string; tag: string };
const TOOLS: Tool[] = [
  { id: 'qr', icon: <QrCode />, num: '01', title: 'QR Code Studio', desc: 'Turn any link, text, Wi-Fi network or contact into a scannable code.', tag: 'PNG · SVG' },
  { id: 'barcode', icon: <BarcodeIcon />, num: '02', title: 'Barcode Studio', desc: 'Generate clean, print-ready barcodes in nine formats.', tag: '9 FORMATS' },
  { id: 'links', icon: <Link2 />, num: '03', title: 'Short Links', desc: 'Create memorable links, protect them and track every click.', tag: 'TRACKING' },
  { id: 'bulk', icon: <Grid2X2 />, num: '04', title: 'Bulk Tools', desc: 'Validate and export up to 100 codes in one ZIP.', tag: 'ZIP EXPORT' },
];

export default function Dashboard({ go, saved }: { go: (p: PageId) => void; saved: SavedApi }) {
  const [links, setLinks] = useState<{ count: number; clicks: number } | null | 'offline'>(null);
  useEffect(() => {
    let live = true;
    api.list().then((l) => live && setLinks({ count: l.length, clicks: l.reduce((n, x) => n + x.clicks, 0) })).catch(() => live && setLinks('offline'));
    return () => { live = false; };
  }, []);

  const qrCount = saved.saved.filter((s) => s.kind === 'QR').length;
  const barCount = saved.saved.length - qrCount;
  const today = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());
  const linkStat = (v?: number) => (links === null ? '…' : links === 'offline' ? '—' : String(v));

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow accent">{today.toUpperCase()}</div>
          <h1>Make every link and code <span className="accent">work harder.</span></h1>
          <p>QR codes, barcodes and short links — generated in your browser, organised in one calm workspace.</p>
          <div className="actions">
            <button className="btn btn-primary" onClick={() => go('qr')}>Create a QR code <ArrowRight size={16} /></button>
            <button className="btn btn-secondary" onClick={() => go('links')}>Shorten a link</button>
          </div>
        </div>
        <div className="hero-art" aria-hidden>
          <div className="orbit o1" /><div className="orbit o2" />
          <div className="art-core"><QrCode size={40} /></div>
        </div>
      </section>

      <div className="stat-row">
        <div className="stat"><span>Saved assets</span><b>{saved.saved.length}</b></div>
        <div className="stat"><span>QR codes</span><b>{qrCount}</b></div>
        <div className="stat"><span>Barcodes</span><b>{barCount}</b></div>
        <div className="stat"><span>Short links</span><b>{linkStat(links && links !== 'offline' ? links.count : 0)}</b></div>
        <div className="stat"><span>Total clicks</span><b>{linkStat(links && links !== 'offline' ? links.clicks : 0)}</b></div>
      </div>

      <div className="section-bar"><div><div className="eyebrow">YOUR TOOLKIT</div><h2>Pick up where you left off</h2></div></div>
      <div className="tool-grid">
        {TOOLS.map((t) => (
          <button key={t.id} className="tool-card" onClick={() => go(t.id)}>
            <div className="tool-top"><div className="tool-icon">{t.icon}</div><span className="mono muted">{t.num}</span></div>
            <h3>{t.title}</h3>
            <p>{t.desc}</p>
            <div className="tool-foot"><span className="tag">{t.tag}</span><ArrowUpRight size={18} /></div>
          </button>
        ))}
      </div>

      <section className="panel recent">
        <div className="section-bar tight"><div><div className="eyebrow">RECENT ACTIVITY</div><h3>Latest creations</h3></div><button className="btn btn-ghost btn-sm" onClick={() => go('workspace')}>View workspace <ArrowUpRight size={14} /></button></div>
        {saved.saved.length === 0 ? (
          <div className="empty-inline"><History size={20} /><span>Assets you save from the studios will show up here.</span></div>
        ) : (
          <ul className="activity">
            {saved.saved.slice(0, 5).map((s) => (
              <li key={s.id}>
                <span className="activity-icon">{s.kind === 'QR' ? <QrCode size={16} /> : <BarcodeIcon size={16} />}</span>
                <div><b title={s.value}>{truncate(s.value, 60)}</b><small>{s.kind} · {formatDate(s.date)}</small></div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
