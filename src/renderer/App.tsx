import { useCallback, useEffect, useRef, useState } from 'react';
import type { BootstrapData } from '../shared/types';
import { api } from './lib/bridge';
import { errorMessage } from './lib/format';
import { pageLabel, type PageId } from './lib/navigation';
import { Ambient } from './components/Ambient';
import { Icon } from './components/Icons';
import { Sidebar } from './components/Sidebar';
import { TitleBar } from './components/TitleBar';
import { ToastStack, type ToastItem, type ToastTone } from './components/ToastStack';
import { Dashboard } from './pages/Dashboard';
import { Optimizer } from './pages/Optimizer';
import { Network } from './pages/Network';
import { Processes } from './pages/Processes';
import { Activity } from './pages/Activity';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  const [data, setData] = useState<BootstrapData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<PageId>('dashboard');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastId = useRef(0);
  const mainRef = useRef<HTMLElement | null>(null);

  const refresh = useCallback(async () => {
    const next = await api.bootstrap();
    setData(next);
    setError(null);
  }, []);

  const boot = useCallback(async () => {
    setError(null);
    try {
      await refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, [refresh]);

  useEffect(() => {
    void boot();
  }, [boot]);

  const notify = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = toastId.current + 1;
    toastId.current = id;
    setToasts((previous) => [...previous.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((previous) => previous.filter((toast) => toast.id !== id));
    }, 5200);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  const navigate = useCallback((next: PageId) => {
    setPage(next);
  }, []);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [page]);

  useEffect(() => {
    let frame = 0;
    const onMove = (event: MouseEvent) => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const root = document.documentElement;
        root.style.setProperty('--gx', `${event.clientX}px`);
        root.style.setProperty('--gy', `${event.clientY}px`);
        const target = event.target as Element | null;
        const glass = target?.closest?.('.glass') as HTMLElement | null;
        if (!glass) return;
        const rect = glass.getBoundingClientRect();
        glass.style.setProperty('--mx', `${event.clientX - rect.left}px`);
        glass.style.setProperty('--my', `${event.clientY - rect.top}px`);
      });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMove);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  if (!data) {
    return (
      <>
        <Ambient motion />
        <div className="boot">
          <pre className="boot-ascii" aria-hidden="true">{
            `   .-~~~-.
 .'  ✿ ✿  '.
(  ✿ ✿ ✿  )
 '.  ✿  .'
   '-.-'`
          }</pre>
          <div className="boot-word">
            flower<span>/performance</span>
          </div>
          {error ? (
            <>
              <p className="boot-error">{error}</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void boot()}>
                Try again
              </button>
            </>
          ) : (
            <div className="boot-line">
              <span className="spinner" />
              Reading local systems…
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="app">
      <Ambient motion={data.settings.ambientMotion} />
      <TitleBar info={data.info} pageName={pageLabel(page)} />
      <div className="viewport-gate">
        <div className="viewport-gate-mark" aria-hidden="true">
          ✿
        </div>
        <span className="mono-label">FLOWER PERFORMANCE PACK</span>
        <h1>Built for the desktop.</h1>
        <p>
          The control surface needs a window at least 1120 px wide. Open the Windows app, or
          widen this preview.
        </p>
        <span className="viewport-gate-meta">
          WINDOWS 10 / 11 · x64 · v{data.info.version}
        </span>
      </div>
      <div className="shell">
        <Sidebar info={data.info} page={page} onNavigate={navigate} />
        <main className="main" ref={mainRef}>
          <div className="page-transition" key={page}>
            {page === 'dashboard' && (
              <Dashboard data={data} refresh={refresh} notify={notify} navigate={navigate} />
            )}
            {page === 'optimizer' && <Optimizer data={data} refresh={refresh} notify={notify} />}
            {page === 'network' && <Network data={data} refresh={refresh} notify={notify} />}
            {page === 'processes' && <Processes data={data} notify={notify} />}
            {page === 'activity' && <Activity data={data} refresh={refresh} notify={notify} />}
            {page === 'settings' && <SettingsPage data={data} refresh={refresh} notify={notify} />}
          </div>
          <footer className="app-foot">
            <span className="app-foot-brand">
              <span aria-hidden="true">✿</span> FLOWER PERFORMANCE PACK
            </span>
            <span className="app-foot-note">
              Local systems only · No telemetry
            </span>
            <button
              type="button"
              className="app-foot-link"
              onClick={() => api.openExternal('https://voracheez.xyz')}
            >
              voracheez.xyz
              <Icon name="external" size={11} />
            </button>
          </footer>
        </main>
      </div>
      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
