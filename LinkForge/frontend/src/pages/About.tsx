import { ArrowLeftRight } from 'lucide-react';
import { PageHeading } from '../components/ui';
import { APP_VERSION } from '../lib/utils';

const STACK = ['React', 'TypeScript', 'Vite', 'Vercel Functions', 'Upstash Redis', 'qrcode', 'JsBarcode'];

export default function About() {
  return (
    <>
      <PageHeading eyebrow="LINKFORGE / ABOUT" title="Tools that work together." desc="A focused workspace for creating, managing and sharing useful assets." />
      <section className="about-hero">
        <div className="about-symbol"><ArrowLeftRight size={40} /></div>
        <div>
          <div className="eyebrow accent">MAKE EVERY LINK AND CODE WORK HARDER</div>
          <h2>Less tool switching. <span className="muted">More getting things done.</span></h2>
          <p>LinkForge brings QR codes, barcodes, short links and batch generation into one fast workspace. Codes are generated in your browser — your content never leaves your device unless you create a short link.</p>
        </div>
      </section>
      <div className="about-grid">
        <div className="panel"><span className="mono muted">01 / CREATE</span><h3>QR &amp; barcodes</h3><p>Live previews, validation, colour-contrast checks and PNG/SVG export.</p></div>
        <div className="panel"><span className="mono muted">02 / CONNECT</span><h3>Short links</h3><p>Serverless redirects with click counts, expiry dates and password protection.</p></div>
        <div className="panel"><span className="mono muted">03 / SCALE</span><h3>Bulk generation</h3><p>Import lists, catch invalid rows early and export a ZIP with a summary.</p></div>
      </div>
      <div className="stack-tags"><span className="eyebrow">BUILT WITH</span>{STACK.map((s) => <span key={s} className="tag">{s}</span>)}<span className="tag">v{APP_VERSION}</span></div>
    </>
  );
}
