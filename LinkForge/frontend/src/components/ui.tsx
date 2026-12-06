import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { reportError } from '../lib/report';
import { AlertCircle, AlertTriangle, Info, Loader2, Trash2 } from 'lucide-react';

export function PageHeading({ eyebrow, title, desc, action }: { eyebrow: string; title: string; desc: string; action?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{desc}</p>
      </div>
      {action}
    </div>
  );
}

/** Wrapping the control in <label> associates the text with the input without ids. */
export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <label className={`field ${error ? 'has-error' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-msg error" role="alert">{error}</span> : hint ? <span className="field-msg">{hint}</span> : null}
    </label>
  );
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field color-field">
      <span className="field-label">{label}</span>
      <span className="color-input">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} />
        <code>{value.toUpperCase()}</code>
      </span>
    </label>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`toggle ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: readonly T[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" role="tab" aria-selected={value === o} className={value === o ? 'selected' : ''} onClick={() => onChange(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <b>{title}</b>
      <span>{text}</span>
      {action}
    </div>
  );
}

export function Banner({ tone = 'info', children, action }: { tone?: 'info' | 'warn' | 'error'; children: ReactNode; action?: ReactNode }) {
  const Icon = tone === 'error' ? AlertCircle : tone === 'warn' ? AlertTriangle : Info;
  return (
    <div className={`banner ${tone}`} role={tone === 'error' ? 'alert' : 'note'}>
      <Icon size={16} />
      <div>{children}</div>
      {action}
    </div>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <Loader2 size={size} className="spin" aria-hidden />;
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="skeleton-stack" aria-busy="true" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}

/** Two-step destructive button: first click arms it, second confirms. Avoids blocking window.confirm dialogs. */
export function ConfirmButton({ onConfirm, label, confirmLabel = 'Confirm', icon = <Trash2 size={15} />, className = 'icon-action danger', iconOnly = true }: { onConfirm: () => void; label: string; confirmLabel?: string; icon?: ReactNode; className?: string; iconOnly?: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 3500);
    return () => window.clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      className={`${className} ${armed ? 'armed' : ''}`}
      title={armed ? confirmLabel : label}
      aria-label={armed ? confirmLabel : label}
      onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}
    >
      {armed ? <span className="confirm-text">{confirmLabel}</span> : iconOnly ? icon : <>{icon}<span>{label}</span></>}
    </button>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
    reportError('react', error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <EmptyState
        icon={<AlertCircle size={28} />}
        title="Something went wrong on this page"
        text="Your saved assets are safe. Reload the page to try again."
        action={<button className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>}
      />
    );
  }
}
