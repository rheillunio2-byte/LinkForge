import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, ImagePlus, Plus, QrCode, X } from 'lucide-react';
import { Banner, ColorField, Field, PageHeading, Segmented } from '../components/ui';
import { useToast } from '../components/toast';
import type { SavedApi } from '../lib/saved';
import { download, svgToDataUrl } from '../lib/utils';
import { effectiveLevel, loadLogo, renderQr } from '../lib/qrRender';
import type { DotStyle, EyeStyle } from '../lib/qrStyle';
import { isEmail, isHttpUrl, isPhone, mailtoPayload, normalizeUrl, qrColorWarning, telPayload, wifiPayload, type WifiSecurity } from '../lib/validate';

const TYPES = ['URL', 'Text', 'Wi-Fi', 'Email', 'Phone'] as const;
type QrType = (typeof TYPES)[number];
type Level = 'L' | 'M' | 'Q' | 'H';

export default function QRStudio({ saved }: { saved: SavedApi }) {
  const notify = useToast();
  const [type, setType] = useState<QrType>('URL');
  const [url, setUrl] = useState('https://linkforge.app');
  const [text, setText] = useState('');
  const [ssid, setSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [security, setSecurity] = useState<WifiSecurity>('WPA');
  const [hidden, setHidden] = useState(false);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [fg, setFg] = useState('#111310');
  const [bg, setBg] = useState('#ffffff');
  const [size, setSize] = useState(320);
  const [level, setLevel] = useState<Level>('M');
  const [margin, setMargin] = useState(3);
  const [dots, setDots] = useState<DotStyle>('Square');
  const [eyes, setEyes] = useState<EyeStyle>('Square');
  const [logo, setLogo] = useState('');
  const [logoSize, setLogoSize] = useState(20);
  const logoInput = useRef<HTMLInputElement>(null);
  const [png, setPng] = useState('');
  const [svg, setSvg] = useState('');
  const [genError, setGenError] = useState('');

  // Validation per content type: `payload` is what gets encoded, `problem` blocks output.
  const { payload, problem, hint } = useMemo(() => {
    switch (type) {
      case 'URL': {
        const v = normalizeUrl(url);
        return { payload: v, problem: v ? null : 'Enter a destination.', hint: v && !isHttpUrl(v) ? 'This is not an http(s) address — it will still be encoded as typed.' : null };
      }
      case 'Text':
        return { payload: text, problem: text.trim() ? null : 'Enter some text.', hint: null };
      case 'Wi-Fi':
        return { payload: ssid ? wifiPayload(ssid, wifiPass, security, hidden) : '', problem: ssid.trim() ? (security !== 'nopass' && !wifiPass ? 'Enter the network password.' : null) : 'Enter the network name.', hint: null };
      case 'Email':
        return { payload: mailtoPayload(email), problem: isEmail(email) ? null : 'Enter a valid email address.', hint: null };
      case 'Phone':
        return { payload: telPayload(phone), problem: isPhone(phone) ? null : 'Enter a valid phone number.', hint: null };
    }
  }, [type, url, text, ssid, wifiPass, security, hidden, email, phone]);

  const colorWarning = qrColorWarning(fg, bg);
  const ready = !problem && !!payload;

  useEffect(() => {
    if (!ready) {
      setPng('');
      setSvg('');
      setGenError('');
      return;
    }
    let live = true;
    renderQr(payload, { size, margin, fg, bg, level, dots, eyes, logo, logoSize })
      .then((out) => {
        if (!live) return;
        setPng(out.png);
        setSvg(out.svg);
        setGenError('');
      })
      .catch(() => {
        if (!live) return;
        setPng('');
        setSvg('');
        setGenError('That is too much data for a QR code. Shorten the content or lower the error correction level.');
      });
    return () => {
      live = false;
    };
  }, [ready, payload, size, fg, bg, level, margin, dots, eyes, logo, logoSize]);

  const save = () => {
    if (!png) return notify('Fix the content first, then save.', 'error');
    saved.add('QR', payload, { fg, bg, level, margin, size, dots, eyes, ...(logo ? { logo, logoSize } : {}) });
    notify('Saved to My Workspace.');
  };

  return (
    <>
      <PageHeading eyebrow="CREATE / 01" title="QR Code Studio" desc="Make a code worth scanning. Customize every detail and preview it live." />
      <div className="studio">
        <section className="panel">
          <div className="panel-title"><span className="step">1</span><b>Content</b></div>
          <Segmented label="Content type" value={type} options={TYPES} onChange={setType} />

          <div className="stack">
            {type === 'URL' && (
              <Field label="Destination URL" error={problem && !url.trim() ? problem : null} hint={hint}>
                <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com" inputMode="url" autoComplete="off" spellCheck={false} />
              </Field>
            )}
            {type === 'Text' && (
              <Field label="Plain text" error={problem && !text.trim() ? problem : null}>
                <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Enter your message…" rows={4} />
              </Field>
            )}
            {type === 'Wi-Fi' && (
              <>
                <Field label="Network name (SSID)"><input value={ssid} onChange={(e) => setSsid(e.target.value)} placeholder="Your Wi-Fi network" autoComplete="off" /></Field>
                <div className="grid-2">
                  <Field label="Security">
                    <select value={security} onChange={(e) => setSecurity(e.target.value as WifiSecurity)}>
                      <option value="WPA">WPA / WPA2 / WPA3</option>
                      <option value="WEP">WEP</option>
                      <option value="nopass">No password</option>
                    </select>
                  </Field>
                  {security !== 'nopass' && (
                    <Field label="Password"><input value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} placeholder="Network password" autoComplete="off" /></Field>
                  )}
                </div>
                <label className="check"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> Hidden network</label>
              </>
            )}
            {type === 'Email' && (
              <Field label="Email address" error={email && problem ? problem : null}>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="hello@example.com" autoComplete="off" />
              </Field>
            )}
            {type === 'Phone' && (
              <Field label="Phone number" error={phone && problem ? problem : null}>
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 000 0000" autoComplete="off" />
              </Field>
            )}
          </div>

          <div className="panel-title"><span className="step">2</span><b>Appearance</b></div>
          <div className="grid-2">
            <ColorField label="Foreground" value={fg} onChange={setFg} />
            <ColorField label="Background" value={bg} onChange={setBg} />
          </div>
          {colorWarning && <Banner tone="warn">{colorWarning}</Banner>}
          <div className="grid-2">
            <Field label="Output size">
              <select value={size} onChange={(e) => setSize(+e.target.value)}>
                {[220, 320, 480, 640, 1024].map((s) => <option key={s} value={s}>{s} × {s} px</option>)}
              </select>
            </Field>
            <Field label="Error correction">
              <select value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                <option value="L">Low · 7%</option>
                <option value="M">Medium · 15%</option>
                <option value="Q">Quartile · 25%</option>
                <option value="H">High · 30%</option>
              </select>
            </Field>
          </div>
          <Field label={`Quiet zone · ${margin} modules`}>
            <input type="range" min={1} max={8} value={margin} onChange={(e) => setMargin(+e.target.value)} />
          </Field>

          <div className="panel-title"><span className="step">3</span><b>Style</b></div>
          <div className="grid-2">
            <div className="field"><span className="field-label">Dot shape</span><Segmented label="Dot shape" value={dots} options={['Square', 'Rounded', 'Dots'] as const} onChange={setDots} /></div>
            <div className="field"><span className="field-label">Corner eyes</span><Segmented label="Corner eyes" value={eyes} options={['Square', 'Rounded', 'Circle'] as const} onChange={setEyes} /></div>
          </div>
          <div className="field">
            <span className="field-label">Centre logo (optional)</span>
            <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try { setLogo(await loadLogo(f)); } catch (err) { notify(err instanceof Error ? err.message : 'Could not load that image.', 'error'); }
            }} />
            <div className="actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => logoInput.current?.click()}><ImagePlus size={15} /> {logo ? 'Replace logo' : 'Upload logo'}</button>
              {logo && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLogo('')}><X size={15} /> Remove</button>}
            </div>
          </div>
          {logo && (
            <>
              <Field label={`Logo size · ${logoSize}%`}><input type="range" min={10} max={26} value={logoSize} onChange={(e) => setLogoSize(+e.target.value)} /></Field>
              <Banner tone="info">Error correction is set to High while a logo is used, so the code still scans. Test it with your phone before printing.</Banner>
            </>
          )}
        </section>

        <aside className="panel preview">
          <div className="preview-head"><div><div className="eyebrow">LIVE OUTPUT</div><h3>Your QR code</h3></div><span className="pill live"><i />Live</span></div>
          <div className="stage">
            <div className="paper" style={{ background: bg }}>
              {png ? <img src={png} alt={`QR code for ${type.toLowerCase()}`} /> : (
                <div className="placeholder"><QrCode size={56} /><span>{genError || (problem ?? 'Enter content to generate')}</span></div>
              )}
            </div>
          </div>
          {genError && <Banner tone="error">{genError}</Banner>}
          <dl className="meta">
            <div><dt>Format</dt><dd>QR · {type.toUpperCase()}</dd></div>
            <div><dt>Size</dt><dd>{size} × {size}</dd></div>
            <div><dt>Level</dt><dd>{effectiveLevel({ level, logo })}</dd></div>
          </dl>
          <div className="actions">
            <button className="btn btn-primary" disabled={!png} onClick={() => { download(png, 'linkforge-qr.png'); notify('PNG downloaded.'); }}><ArrowDownToLine size={16} /> PNG</button>
            <button className="btn btn-secondary" disabled={!svg} onClick={() => { download(svgToDataUrl(svg), 'linkforge-qr.svg'); notify('SVG downloaded.'); }}><ArrowDownToLine size={16} /> SVG</button>
            <button className="btn btn-ghost" disabled={!png} onClick={save}><Plus size={16} /> Save</button>
          </div>
        </aside>
      </div>
    </>
  );
}
