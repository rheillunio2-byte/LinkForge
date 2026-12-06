import { useMemo, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { Banner, Field, Spinner } from './ui';
import { ApiError, api, type ShortLink } from '../lib/api';
import { toDateInput, tomorrowInputValue } from '../lib/utils';
import { endOfLocalDayIso, isHttpUrl, normalizeUrl, passwordError } from '../lib/validate';

/** Tiny 7-day bar chart. Decorative; the numbers are exposed through the label. */
export function Sparkline({ data }: { data: number[] }) {
  const max = Math.max(1, ...data);
  const total = data.reduce((a, b) => a + b, 0);
  return (
    <svg className="spark" viewBox="0 0 49 24" role="img" aria-label={`${total} click${total === 1 ? '' : 's'} in the last 7 days`}>
      {data.map((v, i) => {
        const h = v === 0 ? 2 : 3 + (v / max) * 19;
        return <rect key={i} x={i * 7} y={24 - h} width={5} height={h} rx={1.5} className={v ? 'on' : ''} />;
      })}
    </svg>
  );
}

export function LinkEditor({ link, onSaved, onCancel }: { link: ShortLink; onSaved: (l: ShortLink) => void; onCancel: () => void }) {
  const originalDate = useMemo(() => toDateInput(link.expiresAt), [link.expiresAt]);
  const [url, setUrl] = useState(link.url);
  const [expires, setExpires] = useState(originalDate);
  const [password, setPassword] = useState('');
  const [removePw, setRemovePw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const normalized = normalizeUrl(url);
  const urlProblem = isHttpUrl(normalized) ? null : 'Enter a valid web address.';
  const pwProblem = passwordError(password);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (urlProblem || pwProblem) return;
    const body: Parameters<typeof api.update>[1] = {};
    if (normalized !== link.url) body.url = normalized;
    if (expires !== originalDate) body.expiresAt = expires ? endOfLocalDayIso(expires) ?? null : null;
    if (removePw) body.removePassword = true;
    else if (password) body.password = password;
    if (Object.keys(body).length === 0) return onCancel();
    setSaving(true);
    try {
      onSaved(await api.update(link.id, body));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save your changes.');
      setSaving(false);
    }
  };

  return (
    <form className="link-editor" onSubmit={submit} noValidate>
      <Field label="Destination URL" error={urlProblem}>
        <input value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" autoComplete="off" spellCheck={false} />
      </Field>
      <div className="grid-2">
        <Field label="Expires" hint={expires ? 'Ends at the end of that day' : 'Never expires'}>
          <span className="input-affix">
            <input type="date" value={expires} min={tomorrowInputValue()} onChange={(e) => setExpires(e.target.value)} />
          </span>
        </Field>
        <Field label={link.passwordProtected ? 'Replace password' : 'Add password'} error={pwProblem} hint={link.passwordProtected ? 'Leave blank to keep the current one.' : 'Optional · at least 6 characters'}>
          <input type="password" value={password} onChange={(e) => { setPassword(e.target.value); setRemovePw(false); }} autoComplete="new-password" disabled={removePw} />
        </Field>
      </div>
      <div className="editor-row">
        {expires && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExpires('')}>Remove expiry</button>}
        {link.passwordProtected && (
          <label className="check"><input type="checkbox" checked={removePw} onChange={(e) => { setRemovePw(e.target.checked); if (e.target.checked) setPassword(''); }} /> Remove password protection</label>
        )}
      </div>
      <p className="muted editor-note">The short address <b>/{link.alias}</b> can’t be changed, so QR codes and shared links keep working.</p>
      {error && <Banner tone="error">{error}</Banner>}
      <div className="actions">
        <button className="btn btn-primary btn-sm" type="submit" disabled={saving}>{saving ? <><Spinner /> Saving…</> : <><Save size={14} /> Save changes</>}</button>
        <button className="btn btn-ghost btn-sm" type="button" onClick={onCancel} disabled={saving}>Cancel</button>
      </div>
    </form>
  );
}
