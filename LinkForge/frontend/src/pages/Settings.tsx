import { useEffect, useRef, useState } from 'react';
import { Copy, Download, KeyRound, LogIn, LogOut, Trash2, Upload } from 'lucide-react';
import { Banner, ConfirmButton, PageHeading, Segmented, Toggle } from '../components/ui';
import { useToast } from '../components/toast';
import { api, getOwnerKey, isValidOwnerKey, setOwnerKey, type Health, type Session } from '../lib/api';
import { parseBackup, serializeBackup } from '../lib/backup';
import type { SavedApi } from '../lib/saved';
import { APP_VERSION, copyText, downloadBlob, safeStorage } from '../lib/utils';

const THEMES = ['Dark', 'Light', 'System'] as const;
type Theme = (typeof THEMES)[number];

export function applyTheme(theme: Theme) {
  const dark = theme === 'System' ? window.matchMedia('(prefers-color-scheme: dark)').matches : theme === 'Dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export default function Settings({ saved }: { saved: SavedApi }) {
  const notify = useToast();
  const [theme, setTheme] = useState<Theme>(() => (THEMES.find((t) => t === safeStorage.get('linkforge-theme')) ?? 'Dark'));
  const [compact, setCompact] = useState(() => safeStorage.get('linkforge-compact-nav') === 'true');
  const [health, setHealth] = useState<Health | null | 'offline'>(null);
  const [showKey, setShowKey] = useState(false);
  const [restore, setRestore] = useState('');
  const [session, setSession] = useState<Session | null>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const authResult = /[?&]auth=(\w+)/.exec(window.location.hash)?.[1];

  useEffect(() => {
    applyTheme(theme);
    safeStorage.set('linkforge-theme', theme);
  }, [theme]);
  useEffect(() => {
    document.documentElement.dataset.navCompact = String(compact);
    safeStorage.set('linkforge-compact-nav', String(compact));
  }, [compact]);
  useEffect(() => {
    let live = true;
    api.health().then((h) => live && setHealth(h)).catch(() => live && setHealth('offline'));
    return () => { live = false; };
  }, []);

  // Signed in: move links made with this browser's key into the account (a no-op when there are none).
  useEffect(() => {
    let live = true;
    api.session().then(async (sess) => {
      if (!live) return;
      setSession(sess);
      if (sess.user) {
        const moved = await api.claim().catch(() => 0);
        if (live && moved > 0) notify(`${moved} short link${moved === 1 ? '' : 's'} moved to your account.`);
      }
    }).catch(() => live && setSession({ configured: false, user: null }));
    return () => { live = false; };
  }, [notify]);

  const exportBackup = () => {
    downloadBlob(new Blob([serializeBackup(saved.saved)], { type: 'application/json' }), `linkforge-backup-${new Date().toISOString().slice(0, 10)}.json`);
    notify('Backup downloaded.');
  };
  const importBackup = async (file: File) => {
    const parsed = parseBackup(await file.text());
    if ('error' in parsed) return notify(parsed.error, 'error');
    const added = saved.importItems(parsed.items);
    notify(`Imported ${added} asset${added === 1 ? '' : 's'}${parsed.items.length - added ? `, ${parsed.items.length - added} already present` : ''}${parsed.skipped ? `, ${parsed.skipped} skipped` : ''}.`);
  };

  const key = getOwnerKey();
  const restoreOk = isValidOwnerKey(restore.trim());

  return (
    <>
      <PageHeading eyebrow="PREFERENCES" title="Settings" desc="Tune LinkForge to fit the way you work." />
      <div className="settings">
        <div className="setting">
          <div><h3>Appearance</h3><p>Choose a dark, light or system theme.</p></div>
          <Segmented label="Theme" value={theme} options={THEMES} onChange={(t) => { setTheme(t); notify(`${t} theme selected.`); }} />
        </div>
        <div className="setting">
          <div><h3>Compact navigation</h3><p>Show icons only in the top bar to leave more room.</p></div>
          <Toggle checked={compact} onChange={setCompact} label="Compact navigation" />
        </div>
        <div className="setting">
          <div><h3>Local data</h3><p>{saved.saved.length} saved asset{saved.saved.length === 1 ? ' is' : 's are'} kept in this browser only.</p></div>
          <ConfirmButton className="btn btn-secondary" iconOnly={false} label="Clear saved assets" confirmLabel="Click again to clear" onConfirm={() => { saved.clear(); notify('Saved assets cleared.'); }} icon={<Trash2 size={15} />} />
        </div>

        {authResult === 'failed' && <Banner tone="error">GitHub sign-in did not complete. Please try again.</Banner>}
        <div className="setting stacked">
          <div>
            <h3>Account</h3>
            <p>{session?.user ? <>Signed in as <b>{session.user.name}</b> (@{session.user.login}). Your short links follow your account on any device.</> : 'Sign in with GitHub to keep your short links across browsers and devices. Optional — LinkForge works without an account.'}</p>
          </div>
          {session === null ? <span className="muted">Checking…</span> : session.user ? (
            <div className="actions"><button className="btn btn-secondary" onClick={async () => { await api.logout().catch(() => undefined); window.location.reload(); }}><LogOut size={15} /> Sign out</button></div>
          ) : session.configured ? (
            <div className="actions"><a className="btn btn-primary" href="/api/auth/github"><LogIn size={15} /> Sign in with GitHub</a></div>
          ) : (
            <Banner tone="info">Sign-in isn’t set up on this server. The site owner can enable it with the GitHub variables in <code>.env.example</code>.</Banner>
          )}
        </div>

        <div className="setting">
          <div><h3>Backup</h3><p>Download your saved QR codes and barcodes as a file, or restore them in another browser. Short links are kept on the server and are not part of this file.</p></div>
          <div className="actions">
            <input ref={backupInput} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importBackup(f); }} />
            <button className="btn btn-secondary" onClick={exportBackup} disabled={saved.saved.length === 0}><Download size={15} /> Export</button>
            <button className="btn btn-secondary" onClick={() => backupInput.current?.click()}><Upload size={15} /> Import</button>
          </div>
        </div>

        <div className="setting stacked">
          <div><h3>Workspace key</h3><p>When you’re not signed in, this key links the short links you create to this browser. Keep it private; paste it into another browser to manage the same links there.</p></div>
          <div className="key-row">
            <code className="key">{showKey ? key : '•'.repeat(24)}</code>
            <button className="btn btn-secondary btn-sm" onClick={() => setShowKey(!showKey)}>{showKey ? 'Hide' : 'Reveal'}</button>
            <button className="btn btn-secondary btn-sm" onClick={async () => { const ok = await copyText(key); notify(ok ? 'Workspace key copied.' : 'Copy failed.', ok ? 'success' : 'error'); }}><Copy size={14} /> Copy</button>
          </div>
          <div className="key-row">
            <input value={restore} onChange={(e) => setRestore(e.target.value)} placeholder="Paste a workspace key to switch to it" aria-label="Workspace key to restore" autoComplete="off" spellCheck={false} />
            <button className="btn btn-primary btn-sm" disabled={!restoreOk} onClick={() => { setOwnerKey(restore.trim()); notify('Workspace key applied. Reloading…'); window.setTimeout(() => window.location.reload(), 700); }}><KeyRound size={14} /> Use key</button>
          </div>
        </div>

        <div className="setting stacked">
          <div><h3>Short-link service</h3><p>Status of the API that stores and redirects your short links.</p></div>
          {health === null ? <span className="muted">Checking…</span> : health === 'offline' ? (
            <Banner tone="error">The API is not reachable. QR codes, barcodes and bulk tools still work; short links need the API.</Banner>
          ) : (
            <div className="status-grid">
              <div><span>Status</span><b className="ok">Online</b></div>
              <div><span>Storage</span><b>{health.storage === 'redis' ? 'Upstash Redis' : health.storage === 'file' ? 'Local file' : 'In-memory'}</b></div>
              <div><span>Persistent</span><b className={health.persistent ? 'ok' : 'warn'}>{health.persistent ? 'Yes' : 'No — resets on restart'}</b></div>
              <div><span>Version</span><b>v{APP_VERSION}</b></div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
