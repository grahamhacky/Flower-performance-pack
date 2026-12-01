import { useEffect, useState } from 'react';
import type { BootstrapData, Metrics } from '../../shared/types';
import { api } from '../lib/bridge';
import { clamp, errorMessage, formatBytes, formatRate, formatUptime } from '../lib/format';
import type { PageId } from '../lib/navigation';
import type { ToastTone } from '../components/ToastStack';
import { Gauge } from '../components/Gauge';
import { Icon } from '../components/Icons';
import { Sparkline } from '../components/Sparkline';
import { TerminalLog } from '../components/TerminalLog';

interface DashboardProps {
  data: BootstrapData;
  refresh: () => Promise<void>;
  notify: (message: string, tone?: ToastTone) => void;
  navigate: (page: PageId) => void;
}

const TICKER = [
  'REVERSIBLE TWEAKS',
  'NATIVE WIREGUARD',
  'NO TELEMETRY',
  'WINDOWS 10 / 11',
  'RESTORE POINTS',
  'LOW-LATENCY DNS',
  'ADMIN CONTROLLED'
];

export function Dashboard({ data, refresh, notify, navigate }: DashboardProps) {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [probe, setProbe] = useState<number | null>(null);

  const interval = data.settings.sampleInterval;

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const sample = await api.getMetrics();
        if (!alive) return;
        setMetrics(sample);
        setHistory((previous) => [...previous.slice(-59), sample.cpu]);
      } catch {
        /* telemetry pauses silently if the host is busy */
      }
    };
    void tick();
    const timer = window.setInterval(tick, interval);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [interval]);

  const applied = data.tweaks.filter((tweak) => tweak.applied).length;
  const total = data.tweaks.length;
  const activeTunnel = data.vpn.tunnels.find((tunnel) => tunnel.id === data.vpn.active);
  const memPercent = metrics ? clamp((metrics.memUsed / metrics.memTotal) * 100, 0, 100) : 0;

  const run = async (
    key: string,
    action: () => Promise<{ ok: boolean; message: string; changed?: boolean }>
  ) => {
    setBusy(key);
    try {
      const result = await action();
      notify(result.message, result.ok ? 'ok' : 'error');
      if (result.changed) await refresh();
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const measure = async () => {
    setBusy('latency');
    try {
      const value = await api.measureLatency();
      setProbe(value);
      notify(value ? `Route latency is ${value} ms.` : 'The latency probe returned no result.', value ? 'ok' : 'info');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="page dashboard">
      <section className="hero">
        <div className="hero-copy">
          <div className="hero-eyebrow">
            <span className="chip c-live">
              <i />
              SYSTEM READY
            </span>
            <span className="hero-stamp">flower@local:~$ perf --status</span>
          </div>
          <h1 className="hero-title">
            <span className="line">Play at</span>
            <span className="line">
              <em>full bloom.</em>
            </span>
          </h1>
          <pre className="hero-ascii" aria-hidden="true">{
            `  .-~~~-.      +-- FLOWER / PERFORMANCE --+
 (  ✿ ✿  ) --  | petals . frames . routes |
  '-...-'      +--------------------------+`
          }</pre>
          <p className="hero-lede">
            A quieter Windows, a faster frame, a private route. Flower tunes the machine, trims the
            noise and keeps your tunnel one click away.
          </p>
          <div className="hero-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void run('boost', () => api.applyProfile('competitive'))}
              disabled={Boolean(busy) || applied === total}
            >
              {busy === 'boost' ? 'Tuning…' : 'Boost this PC'}
              <Icon name="arrow" size={16} />
            </button>
            <button type="button" className="btn btn-glass" onClick={() => navigate('optimizer')}>
              Review {total} tweaks
            </button>
          </div>
          <div className="hero-stats glass">
            <div className="hero-stat">
              <span>TWEAKS ACTIVE</span>
              <strong>
                {applied}
                <small>/{total}</small>
              </strong>
            </div>
            <div className="hero-stat">
              <span>ROUTE</span>
              <strong className={activeTunnel ? 'is-mint' : 'is-muted'}>
                {activeTunnel ? 'ON' : 'OFF'}
              </strong>
              <small>{activeTunnel ? activeTunnel.name : 'WireGuard idle'}</small>
            </div>
            <div className="hero-stat">
              <span>ACCESS</span>
              <strong>{data.info.isAdmin ? 'ADMIN' : 'USER'}</strong>
              <small>{data.info.isAdmin ? 'Full control' : 'Elevation needed'}</small>
            </div>
          </div>
        </div>

        <aside className="core-card glass">
          <div className="core-bar">
            <span className="terminal-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="terminal-title">flower ~ core</span>
            <span className="core-sample">
              <span className="status-dot" />
              {Math.round(interval / 1000)}S SAMPLE
            </span>
          </div>

          <pre className="core-ascii" aria-hidden="true">{
            `   .-~~~-.
 .'  ✿✿  '.
(  ✿  ✿  ✿  )
 '.  ✿✿  .'
   '-.-'`
          }</pre>

          <div className="core-body">
            <div className="core-head">
              <span className="mono-label">LIVE CORE / 01</span>
              <span className="core-signal">[ live ]</span>
            </div>

            <Gauge value={metrics?.cpu ?? 0} />

          <div className="core-meters">
            <div className="core-meter">
              <div className="meter-row">
                <span>MEMORY</span>
                <span>
                  {formatBytes(metrics?.memUsed ?? 0)}
                  <small> / {formatBytes(metrics?.memTotal ?? data.info.memTotal)}</small>
                </span>
              </div>
              <div className="meter">
                <span style={{ width: `${memPercent}%` }} />
              </div>
            </div>
            <div className="core-net">
              <div>
                <span>DOWN</span>
                <strong>{formatRate(metrics?.down ?? 0)}</strong>
              </div>
              <div>
                <span>UP</span>
                <strong>{formatRate(metrics?.up ?? 0)}</strong>
              </div>
              <div>
                <span>UPTIME</span>
                <strong>{formatUptime(metrics?.uptime ?? 0)}</strong>
              </div>
            </div>
          </div>

            <div className="core-spark">
              <div className="core-spark-head">
                <span>CPU · LAST 60 SAMPLES</span>
                <span>{Math.round(metrics?.cpu ?? 0)}%</span>
              </div>
              <Sparkline values={history} color="#8ff0c4" height={62} />
            </div>

            <div className="core-foot">
              <span>flower@local:~$ watch --core</span>
              <span className="core-foot-bloom" aria-hidden="true">
                ✿ · ✿
              </span>
            </div>
          </div>
        </aside>
      </section>

      <div className="ticker glass" aria-hidden="true">
        <div className="ticker-track">
          {[0, 1].map((pass) =>
            TICKER.map((item, index) => (
              <span className="ticker-item" key={`${pass}-${item}-${index}`}>
                {item}
                <span className="ticker-flower">✿</span>
              </span>
            ))
          )}
        </div>
      </div>

      <div className="dash-grid">
        <section className="panel glass session-panel">
          <div className="panel-head">
            <div>
              <span className="mono-label">SESSION LOG</span>
              <h2>Working notes.</h2>
            </div>
            <button type="button" className="text-button" onClick={() => navigate('activity')}>
              All activity
              <Icon name="arrow" size={14} />
            </button>
          </div>
          <TerminalLog entries={data.log} />
        </section>

        <aside className="panel glass quick-panel">
          <div className="panel-head">
            <div>
              <span className="mono-label">QUICK ACTIONS</span>
              <h2>One touch.</h2>
            </div>
            <span className="panel-count">04</span>
          </div>
          <div className="quick-list">
            <button
              type="button"
              className="quick-row"
              onClick={() => void run('boost', () => api.applyProfile('competitive'))}
              disabled={Boolean(busy)}
            >
              <span className="quick-icon">
                <Icon name="power" size={17} />
              </span>
              <span className="quick-copy">
                <strong>Competitive boost</strong>
                <small>Power plan, input and network tuning</small>
              </span>
              <span className="quick-state">{busy === 'boost' ? '…' : 'RUN'}</span>
            </button>
            <button
              type="button"
              className="quick-row"
              onClick={() => void run('flush', () => api.flushDns())}
              disabled={Boolean(busy)}
            >
              <span className="quick-icon">
                <Icon name="refresh" size={17} />
              </span>
              <span className="quick-copy">
                <strong>Flush DNS cache</strong>
                <small>Clear stale resolver answers</small>
              </span>
              <span className="quick-state">{busy === 'flush' ? '…' : 'RUN'}</span>
            </button>
            <button
              type="button"
              className="quick-row"
              onClick={() => void measure()}
              disabled={Boolean(busy)}
            >
              <span className="quick-icon">
                <Icon name="route" size={17} />
              </span>
              <span className="quick-copy">
                <strong>Measure latency</strong>
                <small>ICMP probe to 1.1.1.1</small>
              </span>
              <span className="quick-state">{probe !== null ? `${probe} MS` : busy === 'latency' ? '…' : 'RUN'}</span>
            </button>
            <button
              type="button"
              className="quick-row"
              onClick={() => navigate('optimizer')}
              disabled={Boolean(busy)}
            >
              <span className="quick-icon">
                <Icon name="tune" size={17} />
              </span>
              <span className="quick-copy">
                <strong>Open the optimizer</strong>
                <small>{total - applied} tweaks still available</small>
              </span>
              <span className="quick-state">OPEN</span>
            </button>
          </div>
        </aside>
      </div>

      <div className="facts glass">
        <div>
          <span>PROCESSOR</span>
          <strong>{data.info.cpu}</strong>
          <small>{data.info.cores} threads</small>
        </div>
        <div>
          <span>GRAPHICS</span>
          <strong>{data.info.gpu}</strong>
          <small>Display adapter</small>
        </div>
        <div>
          <span>PLATFORM</span>
          <strong>{data.info.os}</strong>
          <small>
            {data.info.arch.toUpperCase()}
            {data.info.build ? ` · BUILD ${data.info.build}` : ''}
          </small>
        </div>
      </div>
    </div>
  );
}
