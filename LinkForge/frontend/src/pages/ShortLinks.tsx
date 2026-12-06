import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { Check, Clock, Copy, ExternalLink, Eye, EyeOff, Link2, Lock, MousePointerClick, Pencil, QrCode, RefreshCw, WandSparkles } from 'lucide-react';
import { Banner, ConfirmButton, EmptyState, Field, PageHeading, Skeleton, Spinner } from '../components/ui';
import { useToast } from '../components/toast';
import { LinkEditor, Sparkline } from '../components/LinkEditor';
import { ApiError, api, type Health, type ShortLink } from '../lib/api';
import { copyText, download, formatDate, timeAgo, tomorrowInputValue, truncate } from '../lib/utils';
import { aliasError, endOfLocalDayIso, isHttpUrl, normalizeUrl, passwordError } from '../lib/validate';

export default function ShortLinks() {
  const notify = useToast();
  const [url, setUrl] = useState('');
  const [alias, setAlias] = useState('');
  const [expires, setExpires] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [touched, setTouched] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [created, setCreated] = useState<ShortLink | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [items, setItems] = useState<ShortLink[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<Health | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [links, h] = await Promise.all([api.list(), api.health().catch(() => null)]);
      setItems(links);
      setHealth(h);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : 'Could not load your links.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const normalized = useMemo(() => normalizeUrl(url), [url]);
  const urlProblem = !normalized ? 'Enter the URL you want to shorten.' : !isHttpUrl(normalized) ? 'Enter a valid web address, like https://example.com/page.' : null;
  const aliasProblem = aliasError(alias);
  const pwProblem = passwordError(password);
  const invalid = !!(urlProblem || aliasProblem || pwProblem);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setFormError('');
    if (invalid) return;
    setCreating(true);
    try {
      const link = await api.create({ url: normalized, alias: alias || undefined, expiresAt: endOfLocalDayIso(expires), password: password || undefined });
      setCreated(link);
      setItems((prev) => [link, ...(prev ?? [])]);
      setUrl(''); setAlias(''); setExpires(''); setPassword(''); setTouched(false);
      notify('Short link created.');
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not create the link.');
    } finally {
      setCreating(false);
    }
  };

  const copy = async (link: ShortLink) => {
    const ok = await copyText(link.shortUrl);
    notify(ok ? 'Short link copied.' : 'Copy failed — select the link and copy it manually.', ok ? 'success' : 'error');
  };
  const qr = async (link: ShortLink) => {
    try {
      download(await QRCode.toDataURL(link.shortUrl, { width: 640, margin: 3, color: { dark: '#111310', light: '#ffffff' } }), `linkforge-${link.alias}.png`);
      notify('QR code downloaded.');
    } catch {
      notify('Could not build the QR code.', 'error');
    }
  };
  const remove = async (link: ShortLink) => {
    try {
      await api.remove(link.id);
      setItems((prev) => (prev ?? []).filter((x) => x.id !== link.id));
      if (created?.id === link.id) setCreated(null);
      notify('Link deleted.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Could not delete the link.', 'error');
    }
  };

  const totalClicks = (items ?? []).reduce((n, l) => n + l.clicks, 0);
  const show = (msg: string | null) => (touched ? msg : null);

  return (
    <>
      <PageHeading
        eyebrow="CREATE / 03"
        title="Short Links"
        desc="Give long URLs a cleaner destination. Create, protect and measure your links."
        action={health && <span className={`pill ${health.persistent ? 'live' : 'warn'}`}><i />{health.persistent ? 'Storage online' : 'Temporary storage'}</span>}
      />

      {health && !health.persistent && (
        <Banner tone="warn">
          Links are stored in memory and will reset when the server restarts. Connect a free Upstash Redis database (see <code>.env.example</code>) to keep them permanently.
        </Banner>
      )}

      <div className="two-col">
        <form className="panel" onSubmit={create} noValidate>
          <div className="panel-title"><span className="step">1</span><b>Create a short link</b></div>
          <div className="stack">
            <Field label="Long URL" error={show(urlProblem)} hint={normalized && normalized !== url.trim() && !urlProblem ? `Will use ${truncate(normalized, 60)}` : null}>
              <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-long-destination.com/page" inputMode="url" autoComplete="off" spellCheck={false} />
            </Field>
            <div className="grid-2">
              <Field label="Custom alias (optional)" error={aliasProblem} hint="3–40 letters, numbers, - or _">
                <input value={alias} onChange={(e) => setAlias(e.target.value.trim())} placeholder="my-custom-link" autoComplete="off" spellCheck={false} maxLength={40} />
              </Field>
              <Field label="Expires (optional)" hint="Ends at the end of that day">
                <input type="date" value={expires} min={tomorrowInputValue()} onChange={(e) => setExpires(e.target.value)} />
              </Field>
            </div>
            <Field label="Password (optional)" error={pwProblem} hint="Visitors must enter it before being redirected.">
              <span className="input-affix">
                <input type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" autoComplete="new-password" />
                <button type="button" className="affix-btn" onClick={() => setShowPw(!showPw)} aria-label={showPw ? 'Hide password' : 'Show password'}>{showPw ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </span>
            </Field>
          </div>
          {formError && <Banner tone="error">{formError}</Banner>}
          <button className="btn btn-primary btn-block" type="submit" disabled={creating}>
            {creating ? <><Spinner /> Creating…</> : <><WandSparkles size={16} /> Forge short link</>}
          </button>
        </form>

        <section className="panel info-panel">
          {created ? (
            <div className="success-card" role="status">
              <div className="success-icon"><Check size={22} /></div>
              <div className="eyebrow">LINK READY</div>
              <a className="big-link" href={created.shortUrl} target="_blank" rel="noopener noreferrer">{created.shortUrl}</a>
              <p className="muted">Points to {truncate(created.url, 70)}</p>
              <div className="actions">
                <button className="btn btn-primary" onClick={() => copy(created)}><Copy size={16} /> Copy</button>
                <button className="btn btn-secondary" onClick={() => qr(created)}><QrCode size={16} /> QR code</button>
              </div>
            </div>
          ) : (
            <>
              <div className="info-icon"><Link2 size={30} /></div>
              <div className="eyebrow">LINK INTELLIGENCE</div>
              <h3>Short, simple, measurable.</h3>
              <p className="muted">Every visit is counted and timestamped — no cookies, no personal data about your visitors.</p>
              <ul className="feature-list">
                <li><MousePointerClick size={16} /> Click counts and last-visit time</li>
                <li><Lock size={16} /> Password protection</li>
                <li><Clock size={16} /> Automatic expiry</li>
                <li><QrCode size={16} /> One-click QR code for every link</li>
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="list-section">
        <div className="section-bar">
          <div>
            <div className="eyebrow">YOUR LINKS</div>
            <h2>Link management <span className="badge">{items?.length ?? 0}</span></h2>
          </div>
          <div className="section-bar-actions">
            {items && items.length > 0 && <span className="muted mono">{totalClicks} total click{totalClicks === 1 ? '' : 's'}</span>}
            <button className="btn btn-secondary btn-sm" onClick={load} disabled={loading}><RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh</button>
          </div>
        </div>

        {loading && !items ? <Skeleton lines={3} /> : loadError ? (
          <Banner tone="error" action={<button className="btn btn-secondary btn-sm" onClick={load}>Try again</button>}>{loadError}</Banner>
        ) : !items || items.length === 0 ? (
          <EmptyState icon={<Link2 size={26} />} title="No short links yet" text="Create your first link above. It will show up here with its click count." />
        ) : (
          <ul className="link-list">
            {items.map((l) => (
              <li key={l.id} className="link-row">
                <div className="link-main">
                  <div className="link-short">
                    <b>{l.shortUrl.replace(/^https?:\/\//, '')}</b>
                    {l.passwordProtected && <span className="tag" title="Password protected"><Lock size={11} /> Protected</span>}
                    {l.expired ? <span className="tag danger">Expired</span> : l.expiresAt ? <span className="tag" title={formatDate(l.expiresAt, true)}><Clock size={11} /> Until {formatDate(l.expiresAt)}</span> : null}
                  </div>
                  <span className="link-dest" title={l.url}>{l.url}</span>
                </div>
                <div className="link-stats">
                  <Sparkline data={l.activity ?? []} />
                  <b>{l.clicks}</b>
                  <small>{l.clicks === 1 ? 'click' : 'clicks'} · {l.clicks ? timeAgo(l.lastClickedAt) : `created ${formatDate(l.createdAt)}`}</small>
                </div>
                <div className="link-actions">
                  <button className="icon-action" title="Copy short link" aria-label="Copy short link" onClick={() => copy(l)}><Copy size={15} /></button>
                  <button className="icon-action" title="Download QR code" aria-label="Download QR code" onClick={() => qr(l)}><QrCode size={15} /></button>
                  <button className={`icon-action ${editingId === l.id ? 'active' : ''}`} title="Edit link" aria-label="Edit link" aria-expanded={editingId === l.id} onClick={() => setEditingId(editingId === l.id ? null : l.id)}><Pencil size={15} /></button>
                  <a className="icon-action" title="Open link" aria-label="Open link" href={l.shortUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /></a>
                  <ConfirmButton label="Delete link" confirmLabel="Delete?" onConfirm={() => remove(l)} />
                </div>
                {editingId === l.id && (
                  <LinkEditor
                    link={l}
                    onCancel={() => setEditingId(null)}
                    onSaved={(updated) => {
                      setItems((prev) => (prev ?? []).map((x) => (x.id === updated.id ? updated : x)));
                      if (created?.id === updated.id) setCreated(updated);
                      setEditingId(null);
                      notify('Link updated.');
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
