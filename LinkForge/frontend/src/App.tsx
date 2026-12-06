import { Suspense, lazy, useEffect, useState, type ComponentType } from 'react';
import { Activity, ArrowLeftRight, Barcode as BarcodeIcon, Folder, Grid2X2, Home, Link2, Menu, QrCode, Settings as SettingsIcon, X } from 'lucide-react';
import { ErrorBoundary, Skeleton } from './components/ui';
import { ToastProvider } from './components/toast';
import { PAGES, usePage, type PageId } from './lib/nav';
import { useSaved } from './lib/saved';
import { APP_VERSION } from './lib/utils';
import Dashboard from './pages/Dashboard';
import QRStudio from './pages/QRStudio';
import BarcodeStudio from './pages/BarcodeStudio';
import ShortLinks from './pages/ShortLinks';
import Workspace from './pages/Workspace';
import Settings from './pages/Settings';
import About from './pages/About';

// Bulk Tools pulls in JSZip + PapaParse, so it loads on demand to keep the first paint light.
const BulkTools = lazy(() => import('./pages/BulkTools'));

const NAV: { id: PageId; icon: ComponentType<{ size?: number }> }[] = [
  { id: 'dashboard', icon: Home },
  { id: 'qr', icon: QrCode },
  { id: 'barcode', icon: BarcodeIcon },
  { id: 'links', icon: Link2 },
  { id: 'bulk', icon: Grid2X2 },
  { id: 'workspace', icon: Folder },
];
const label = (id: PageId) => PAGES.find((p) => p.id === id)!.label;

export default function App() {
  const [page, go] = usePage();
  const saved = useSaved();
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [page]);

  return (
    <ToastProvider>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="header">
        <div className="header-inner">
          <a className="brand" href="#/dashboard" aria-label="LinkForge home">
            <span className="brand-mark"><ArrowLeftRight size={17} /></span>
            <span className="brand-name">linkforge<i>.</i></span>
          </a>
          <nav className={`nav ${menu ? 'open' : ''}`} aria-label="Main navigation">
            {NAV.map(({ id, icon: Icon }) => (
              <a key={id} href={`#/${id}`} className={`nav-item ${page === id ? 'active' : ''}`} aria-current={page === id ? 'page' : undefined} title={label(id)}>
                <Icon size={16} /><span>{label(id)}</span>
              </a>
            ))}
            <a href="#/settings" className={`nav-item nav-extra ${page === 'settings' ? 'active' : ''}`} aria-current={page === 'settings' ? 'page' : undefined}><SettingsIcon size={16} /><span>Settings</span></a>
            <a href="#/about" className={`nav-item nav-extra ${page === 'about' ? 'active' : ''}`} aria-current={page === 'about' ? 'page' : undefined}><Activity size={16} /><span>About</span></a>
          </nav>
          <div className="header-actions">
            <a href="#/settings" className={`icon-btn hide-mobile ${page === 'settings' ? 'active' : ''}`} title="Settings" aria-label="Settings"><SettingsIcon size={17} /></a>
            <button className="icon-btn menu-btn" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label={menu ? 'Close menu' : 'Open menu'}>{menu ? <X size={19} /> : <Menu size={19} />}</button>
          </div>
        </div>
      </header>

      <main id="main" className="main">
        <div className="page" key={page}>
          <ErrorBoundary>
            <Suspense fallback={<Skeleton lines={4} />}>
              {page === 'dashboard' && <Dashboard go={go} saved={saved} />}
              {page === 'qr' && <QRStudio saved={saved} />}
              {page === 'barcode' && <BarcodeStudio saved={saved} />}
              {page === 'links' && <ShortLinks />}
              {page === 'bulk' && <BulkTools />}
              {page === 'workspace' && <Workspace saved={saved} />}
              {page === 'settings' && <Settings saved={saved} />}
              {page === 'about' && <About />}
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      <footer className="footer">
        <span>LINKFORGE <i>v{APP_VERSION}</i></span>
        <span>Make every link and code work harder.</span>
        <a href="#/about">About</a>
      </footer>
    </ToastProvider>
  );
}
