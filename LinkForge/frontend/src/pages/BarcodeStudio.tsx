import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, Barcode as BarcodeIcon, Plus } from 'lucide-react';
import { ColorField, Field, PageHeading, Toggle } from '../components/ui';
import { useToast } from '../components/toast';
import type { SavedApi } from '../lib/saved';
import { download, svgToDataUrl } from '../lib/utils';
import { renderBarcode } from '../lib/barcode';
import { BARCODE_FORMATS, formatHint } from '../lib/validate';

export default function BarcodeStudio({ saved }: { saved: SavedApi }) {
  const notify = useToast();
  const [format, setFormat] = useState('CODE128');
  const [value, setValue] = useState('LINKFORGE-2026');
  const [height, setHeight] = useState(110);
  const [width, setWidth] = useState(2);
  const [fontSize, setFontSize] = useState(16);
  const [fg, setFg] = useState('#111310');
  const [bg, setBg] = useState('#ffffff');
  const [display, setDisplay] = useState(true);
  const [error, setError] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const empty = !value.trim();

  useEffect(() => {
    if (empty) { setError(''); return; }
    if (!canvas.current) return;
    setError(renderBarcode(canvas.current, value, format, { fg, bg, height, width, displayValue: display, fontSize }));
  }, [empty, value, format, fg, bg, height, width, display, fontSize]);

  const ok = !empty && !error;

  const downloadPng = () => {
    if (!canvas.current || !ok) return;
    download(canvas.current.toDataURL('image/png'), 'linkforge-barcode.png');
    notify('PNG downloaded.');
  };
  const downloadSvg = () => {
    if (!ok) return;
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    if (renderBarcode(node, value, format, { fg, bg, height, width, displayValue: display, fontSize })) return notify('Could not build the SVG for this value.', 'error');
    download(svgToDataUrl(new XMLSerializer().serializeToString(node)), 'linkforge-barcode.svg');
    notify('SVG downloaded.');
  };
  const save = () => {
    if (!ok) return notify('Fix the barcode input first.', 'error');
    saved.add('Barcode', value, { format, fg, bg, height, width, displayValue: display });
    notify('Saved to My Workspace.');
  };

  return (
    <>
      <PageHeading eyebrow="CREATE / 02" title="Barcode Studio" desc="Generate crisp, versatile barcodes for products, inventory and operations." />
      <div className="studio">
        <section className="panel">
          <div className="panel-title"><span className="step">1</span><b>Barcode data</b></div>
          <div className="stack">
            <Field label="Format" hint={formatHint(format)}>
              <select value={format} onChange={(e) => setFormat(e.target.value)}>
                {BARCODE_FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </Field>
            <Field label="Value" error={error || (empty ? 'Enter a value to encode.' : null)}>
              <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Enter a value to encode" autoComplete="off" spellCheck={false} />
            </Field>
          </div>

          <div className="panel-title"><span className="step">2</span><b>Appearance</b></div>
          <div className="grid-2">
            <ColorField label="Bar colour" value={fg} onChange={setFg} />
            <ColorField label="Background" value={bg} onChange={setBg} />
          </div>
          <div className="grid-2">
            <Field label={`Bar height · ${height}px`}><input type="range" min={50} max={220} value={height} onChange={(e) => setHeight(+e.target.value)} /></Field>
            <Field label={`Bar width · ${width}px`}><input type="range" min={1} max={4} value={width} onChange={(e) => setWidth(+e.target.value)} /></Field>
          </div>
          <div className="grid-2">
            <Field label={`Font size · ${fontSize}px`}><input type="range" min={10} max={28} value={fontSize} onChange={(e) => setFontSize(+e.target.value)} /></Field>
            <div className="field"><span className="field-label">Show value under bars</span><Toggle checked={display} onChange={setDisplay} label="Show value under bars" /></div>
          </div>
        </section>

        <aside className="panel preview">
          <div className="preview-head"><div><div className="eyebrow">LIVE OUTPUT</div><h3>Your barcode</h3></div><span className="pill live"><i />Live</span></div>
          <div className="stage">
            <div className="paper wide" style={{ background: bg }}>
              <canvas ref={canvas} className={ok ? '' : 'hidden'} aria-label="Generated barcode" />
              {!ok && <div className="placeholder"><BarcodeIcon size={52} /><span>{empty ? 'Enter a value to generate' : 'Check your input'}</span></div>}
            </div>
          </div>
          <dl className="meta">
            <div><dt>Format</dt><dd>{BARCODE_FORMATS.find((f) => f.value === format)?.label ?? format}</dd></div>
            <div><dt>Value</dt><dd className="clip">{value || '—'}</dd></div>
          </dl>
          <div className="actions">
            <button className="btn btn-primary" disabled={!ok} onClick={downloadPng}><ArrowDownToLine size={16} /> PNG</button>
            <button className="btn btn-secondary" disabled={!ok} onClick={downloadSvg}><ArrowDownToLine size={16} /> SVG</button>
            <button className="btn btn-ghost" disabled={!ok} onClick={save}><Plus size={16} /> Save</button>
          </div>
        </aside>
      </div>
    </>
  );
}
