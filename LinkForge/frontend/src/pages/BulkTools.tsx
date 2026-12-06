import { useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import JSZip from 'jszip';
import Papa from 'papaparse';
import { AlertTriangle, ArrowDownToLine, Check, Eraser, FileUp, Grid2X2, Wand2 } from 'lucide-react';
import { Banner, EmptyState, Field, PageHeading, Segmented, Spinner } from '../components/ui';
import { useToast } from '../components/toast';
import { renderBarcode } from '../lib/barcode';
import { downloadBlob, truncate } from '../lib/utils';
import { BARCODE_FORMATS, formatHint, parseBatch } from '../lib/validate';

const MAX = 100;
const SAMPLE = 'https://example.com\nhttps://linkforge.app\nHELLO LINKFORGE';
type Kind = 'QR codes' | 'Barcodes';
type Row = { value: string; error: string };

export default function BulkTools() {
  const notify = useToast();
  const [kind, setKind] = useState<Kind>('QR codes');
  const [raw, setRaw] = useState(SAMPLE);
  const [format, setFormat] = useState('CODE128');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const isQr = kind === 'QR codes';
  const { values, truncated } = useMemo(() => parseBatch(raw, MAX), [raw]);
  // Validate every row up front so the user sees problems before exporting.
  const rows: Row[] = useMemo(
    () =>
      values.map((value) => {
        if (isQr) return { value, error: value.length > 1800 ? 'Too long for a QR code' : '' };
        const probe = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        return { value, error: renderBarcode(probe, value, format, {}) ? `Not valid for ${format}` : '' };
      }),
    [values, isQr, format],
  );
  const valid = rows.filter((r) => !r.error);
  const invalid = rows.length - valid.length;

  const importFile = (file: File) => {
    if (file.size > 1_000_000) return notify('That file is larger than 1 MB.', 'error');
    const done = (text: string, label: string) => { setRaw(text); notify(`${label} imported.`); };
    if (file.name.toLowerCase().endsWith('.csv')) {
      Papa.parse<string[]>(file, {
        complete: (r) => done(r.data.flat().map(String).filter(Boolean).join('\n'), 'CSV'),
        error: () => notify('Could not read that CSV file.', 'error'),
      });
    } else {
      const reader = new FileReader();
      reader.onload = () => done(String(reader.result || ''), 'Text file');
      reader.onerror = () => notify('Could not read that file.', 'error');
      reader.readAsText(file);
    }
  };

  const exportZip = async () => {
    if (!valid.length) return;
    setBusy(true);
    try {
      const zip = new JSZip();
      const pad = (i: number) => String(i + 1).padStart(3, '0');
      for (let i = 0; i < rows.length; i++) {
        const { value, error } = rows[i];
        if (error) continue;
        if (isQr) {
          const data = await QRCode.toDataURL(value, { width: 480, margin: 3 });
          zip.file(`${pad(i)}-qr.png`, data.split(',')[1], { base64: true });
        } else {
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          renderBarcode(svg, value, format, {});
          zip.file(`${pad(i)}-barcode.svg`, new XMLSerializer().serializeToString(svg));
        }
        if (i % 10 === 9) await new Promise((r) => setTimeout(r, 0)); // keep the UI responsive
      }
      zip.file('summary.csv', Papa.unparse(rows.map((r, i) => ({ number: i + 1, type: isQr ? 'QR' : `Barcode ${format}`, value: r.value, status: r.error || 'exported' }))));
      downloadBlob(await zip.generateAsync({ type: 'blob' }), 'linkforge-batch.zip');
      notify(`Exported ${valid.length} file${valid.length === 1 ? '' : 's'}${invalid ? ` (${invalid} skipped)` : ''}.`);
    } catch {
      notify('Could not build the ZIP file.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeading eyebrow="CREATE / 04" title="Bulk Tools" desc="One input, many outputs. Check a batch and export it as a ZIP in a few clicks." />
      <div className="two-col">
        <section className="panel">
          <div className="panel-title"><span className="step">1</span><b>Your data</b><span className="muted mono right">MAX {MAX}</span></div>
          <Segmented label="Output type" value={kind} options={['QR codes', 'Barcodes'] as const} onChange={setKind} />
          <div className="stack">
            {!isQr && (
              <Field label="Barcode format" hint={formatHint(format)}>
                <select value={format} onChange={(e) => setFormat(e.target.value)}>
                  {BARCODE_FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                </select>
              </Field>
            )}
            <Field label="Paste values, one per line">
              <textarea rows={9} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="Paste URLs, text or product codes…" spellCheck={false} />
            </Field>
          </div>
          <div className="actions">
            <input ref={fileInput} type="file" accept=".csv,.txt,text/plain,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
            <button className="btn btn-secondary" onClick={() => fileInput.current?.click()}><FileUp size={16} /> Import CSV / TXT</button>
            <button className="btn btn-ghost" onClick={() => setRaw(SAMPLE)}><Wand2 size={16} /> Sample</button>
            <button className="btn btn-ghost" onClick={() => setRaw('')} disabled={!raw}><Eraser size={16} /> Clear</button>
          </div>
          {truncated > 0 && <Banner tone="warn">Only the first {MAX} values are used. {truncated} extra value{truncated === 1 ? ' was' : 's were'} ignored.</Banner>}
        </section>

        <aside className="panel">
          <div className="preview-head">
            <div><div className="eyebrow">BATCH QUEUE</div><h3>Ready to forge</h3></div>
            <span className="badge">{valid.length} / {rows.length}</span>
          </div>
          {rows.length === 0 ? (
            <EmptyState icon={<Grid2X2 size={26} />} title="Your batch starts here" text="Paste values or import a file. Each line becomes one code." />
          ) : (
            <>
              {invalid > 0 && <Banner tone="warn">{invalid} item{invalid === 1 ? '' : 's'} can’t be encoded and will be skipped (listed in summary.csv).</Banner>}
              <ul className="batch-list">
                {rows.map((r, i) => (
                  <li key={`${i}-${r.value}`} className={r.error ? 'bad' : ''}>
                    <span className="batch-index">{String(i + 1).padStart(2, '0')}</span>
                    <div><b>{truncate(r.value, 52)}</b><small>{r.error || (isQr ? 'QR · PNG' : `${format} · SVG`)}</small></div>
                    {r.error ? <AlertTriangle size={15} /> : <Check size={15} />}
                  </li>
                ))}
              </ul>
              <button className="btn btn-primary btn-block" onClick={exportZip} disabled={busy || !valid.length}>
                {busy ? <><Spinner /> Building ZIP…</> : <><ArrowDownToLine size={16} /> Download {valid.length} as ZIP</>}
              </button>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
