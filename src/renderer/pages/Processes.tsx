import { useEffect, useMemo, useState } from 'react';
import type { BootstrapData, PriorityLevel, ProcessInfo } from '../../shared/types';
import { isCriticalProcess } from '../../shared/processes';
import type { ToastTone } from '../components/ToastStack';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { PageHead } from '../components/PageHead';
import { api } from '../lib/bridge';
import { errorMessage } from '../lib/format';

interface ProcessesProps {
  data: BootstrapData;
  notify: (message: string, tone?: ToastTone) => void;
}

export function Processes({ data, notify }: ProcessesProps) {
  const [processes, setProcesses] = useState<ProcessInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [killTarget, setKillTarget] = useState<ProcessInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let inFlight = false;
    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const next = await api.getProcesses();
        if (!alive) return;
        setProcesses(next);
        setError(null);
      } catch (caught) {
        if (alive) setError(errorMessage(caught));
      } finally {
        inFlight = false;
        if (alive) setLoading(false);
      }
    };
    void tick();
    const timer = window.setInterval(tick, 5000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return processes;
    return processes.filter(
      (process) =>
        process.name.toLowerCase().includes(query) ||
        String(process.pid).includes(query) ||
        process.user.toLowerCase().includes(query)
    );
  }, [processes, search]);

  const top = processes[0];
  const protectedCount = processes.filter(
    (process) => isCriticalProcess(process.name) || /flower performance pack/i.test(process.name)
  ).length;

  const refresh = async () => {
    setLoading(true);
    try {
      setProcesses(await api.getProcesses());
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  const changePriority = async (pid: number, level: PriorityLevel) => {
    setBusy(`priority-${pid}`);
    try {
      const result = await api.setPriority(pid, level);
      notify(result.message, result.ok ? 'ok' : 'error');
    } catch (caught) {
      notify(errorMessage(caught), 'error');
    } finally {
      setBusy(null);
    }
  };

  const end = async () => {
    if (!killTarget) return;
    setBusy('kill');
    try {
      const result = await api.killProcess(killTarget.pid);
      notify(result.message, result.ok ? 'ok' : 'error');
      if (result.changed) {
        setProcesses((previous) => previous.filter((process) => process.pid !== killTarget.pid));
      }
      setKillTarget(null);
    } catch (caught) {
      notify(errorMessage(caught), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="page processes">
      <PageHead
        kicker="PROCESS CONTROL"
        title={
          <>
            Trim the <em>noise.</em>
          </>
        }
        sub="See what is actually using the machine, nudge a game's priority, or close the apps you do not need while you play."
        actions={
          <button type="button" className="btn btn-glass btn-sm" onClick={() => void refresh()} disabled={loading}>
            <Icon name="refresh" size={14} />
            {loading ? 'Reading…' : 'Refresh'}
          </button>
        }
      />

      <div className="proc-summary glass">
        <div>
          <span>PROCESSES</span>
          <strong>{processes.length}</strong>
          <small>visible to Flower</small>
        </div>
        <div>
          <span>TOP CONSUMER</span>
          <strong className="is-truncate">{top?.name ?? '—'}</strong>
          <small>{top ? `${top.cpu.toFixed(1)}% CPU` : 'waiting for sample'}</small>
        </div>
        <div>
          <span>PROTECTED</span>
          <strong>{protectedCount}</strong>
          <small>system-critical</small>
        </div>
        <div>
          <span>ELEVATION</span>
          <strong className={data.info.isAdmin ? 'is-mint' : ''}>
            {data.info.isAdmin ? 'ADMIN' : 'STANDARD'}
          </strong>
          <small>{data.info.isAdmin ? 'full process control' : 'some actions may fail'}</small>
        </div>
      </div>

      {error && (
        <div className="notice glass is-warn">
          <span className="notice-icon">
            <Icon name="alert" size={18} />
          </span>
          <div className="notice-copy">
            <strong>Process list paused</strong>
            <span>{error}</span>
          </div>
        </div>
      )}

      <section className="glass table-panel">
        <div className="table-toolbar">
          <div className="search-field">
            <Icon name="search" size={15} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, PID or user"
              aria-label="Search processes"
            />
          </div>
          <span className="toolbar-note">Auto-refresh every 5 seconds</span>
        </div>

        <div className="proc-table">
          <div className="proc-table-head">
            <span>PROCESS</span>
            <span>PID</span>
            <span>CPU</span>
            <span>MEM</span>
            <span>PRIORITY</span>
            <span />
          </div>

          {loading && processes.length === 0 && (
            <div className="proc-loading">
              <span className="spinner" />
              Reading the process table…
            </div>
          )}

          {!loading && filtered.length === 0 && (
            <EmptyState
              glyph="·"
              title="Nothing matches"
              body="Try a different name, PID or user."
            />
          )}

          {filtered.map((process) => {
            const protectedProcess =
              isCriticalProcess(process.name) || /flower performance pack/i.test(process.name);
            return (
              <div className="proc-row" key={process.pid}>
                <div className="proc-name">
                  <span className="proc-avatar" aria-hidden="true">
                    {process.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="proc-name-copy">
                    <strong>{process.name}</strong>
                    <small>{process.user || 'SYSTEM'}</small>
                  </span>
                  {protectedProcess && <span className="chip chip-muted">PROTECTED</span>}
                </div>
                <span className="mono-cell">{process.pid}</span>
                <div className="cpu-cell">
                  <span>{process.cpu.toFixed(1)}%</span>
                  <span className="cpu-bar">
                    <i style={{ width: `${Math.min(100, Math.max(0, process.cpu))}%` }} />
                  </span>
                </div>
                <span className="mono-cell">{process.mem.toFixed(1)}%</span>
                <select
                  className="priority-select"
                  defaultValue=""
                  disabled={protectedProcess || Boolean(busy)}
                  aria-label={`Set priority for ${process.name}`}
                  onChange={(event) => {
                    const level = event.target.value as PriorityLevel | '';
                    event.currentTarget.value = '';
                    if (level) void changePriority(process.pid, level);
                  }}
                >
                  <option value="" disabled>
                    Priority
                  </option>
                  <option value="high">High</option>
                  <option value="above">Above normal</option>
                  <option value="normal">Normal</option>
                </select>
                <button
                  type="button"
                  className="end-button"
                  disabled={protectedProcess || Boolean(busy)}
                  onClick={() => setKillTarget(process)}
                >
                  End
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <div className="process-note">
        <Icon name="shield" size={15} />
        System-critical processes are locked by Flower and by Windows. Ending a normal app can lose
        unsaved work — there is always a confirmation first.
      </div>

      <Modal
        open={Boolean(killTarget)}
        eyebrow="END PROCESS"
        title={`Close ${killTarget?.name ?? 'this process'}?`}
        onClose={() => setKillTarget(null)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setKillTarget(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void end()} disabled={Boolean(busy)}>
              {busy === 'kill' ? 'Closing…' : 'End process'}
            </button>
          </>
        }
      >
        <p className="modal-lede">
          PID {killTarget?.pid} will be terminated immediately. Any unsaved work in that app will be
          lost.
        </p>
        <p className="modal-note">
          Flower cannot close itself or protected Windows processes, and Windows may refuse for
          other users' processes.
        </p>
      </Modal>
    </div>
  );
}
