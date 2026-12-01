import { useState } from 'react';
import type { BootstrapData, LogScope, TweakStatus } from '../../shared/types';
import type { ToastTone } from '../components/ToastStack';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { PageHead } from '../components/PageHead';
import { api } from '../lib/bridge';
import { errorMessage, formatClock, formatRelative } from '../lib/format';

interface ActivityProps {
  data: BootstrapData;
  refresh: () => Promise<void>;
  notify: (message: string, tone?: ToastTone) => void;
}

type Filter = 'all' | LogScope;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'tweak', label: 'Tweaks' },
  { id: 'profile', label: 'Profiles' },
  { id: 'vpn', label: 'Network' },
  { id: 'system', label: 'System' }
];

export function Activity({ data, refresh, notify }: ActivityProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [revertConfirm, setRevertConfirm] = useState(false);

  const applied = data.tweaks.filter((tweak) => tweak.applied);
  const visible = [...data.log]
    .reverse()
    .filter((entry) => filter === 'all' || entry.scope === filter);

  const revertOne = async (tweak: TweakStatus) => {
    setBusy(tweak.id);
    try {
      const result = await api.revertTweak(tweak.id);
      notify(result.message, result.ok ? 'ok' : 'error');
      if (result.changed) await refresh();
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const revertAll = async () => {
    setBusy('revert-all');
    try {
      const result = await api.revertAll();
      notify(result.message, result.ok ? 'ok' : 'error');
      if (result.changed) await refresh();
      setRevertConfirm(false);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const clearLog = async () => {
    setBusy('clear');
    try {
      await api.clearLog();
      await refresh();
      setClearConfirm(false);
      notify('Activity log cleared.', 'ok');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="page activity">
      <PageHead
        kicker="AUDIT TRAIL"
        title={
          <>
            Every move, <em>on record.</em>
          </>
        }
        sub="A local log of what Flower changed, imported or connected. Nothing is uploaded, and the log never contains private keys."
        actions={
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setClearConfirm(true)}
            disabled={data.log.length === 0 || Boolean(busy)}
          >
            Clear log
          </button>
        }
      />

      {data.backups.pendingRestart && (
        <div className="notice glass is-gold">
          <span className="notice-icon">
            <Icon name="refresh" size={18} />
          </span>
          <div className="notice-copy">
            <strong>Restart pending</strong>
            <span>Reboot Windows when convenient to finish the staged tweaks.</span>
          </div>
          <span className="chip chip-warn">RESTART TO FINISH</span>
        </div>
      )}

      <div className="activity-grid">
        <section className="glass activity-panel">
          <div className="panel-head activity-head">
            <div>
              <span className="mono-label">ACTIVITY</span>
              <h2>{visible.length} entries.</h2>
            </div>
            <div className="filter-row">
              {FILTERS.map((entry) => (
                <button
                  type="button"
                  key={entry.id}
                  className={`filter-chip${filter === entry.id ? ' is-active' : ''}`}
                  onClick={() => setFilter(entry.id)}
                  aria-pressed={filter === entry.id}
                >
                  {entry.label}
                </button>
              ))}
            </div>
          </div>

          <div className="activity-list">
            {visible.length === 0 ? (
              <EmptyState
                glyph="·"
                title="No entries in this scope"
                body="Apply a tweak, import a tunnel or change a setting and it will appear here."
              />
            ) : (
              visible.map((entry) => (
                <div className="activity-row" key={entry.id}>
                  <span className={`log-dot is-${entry.level}`} aria-hidden="true" />
                  <span className="activity-time">{formatClock(entry.ts)}</span>
                  <span className={`scope-chip is-${entry.scope}`}>{entry.scope}</span>
                  <span className="activity-message">{entry.message}</span>
                  <span className="activity-relative">{formatRelative(entry.ts)}</span>
                </div>
              ))
            )}
          </div>
        </section>

        <aside className="glass restore-side">
          <div className="restore-top">
            <span className="mono-label">RESTORE POINTS</span>
            <span className="restore-count">{applied.length}</span>
          </div>
          <h2>Back to before.</h2>
          <p className="restore-copy">
            Revert one tweak at a time, or put everything back at once. Flower restores the exact
            values it recorded.
          </p>

          <div className="restore-side-list">
            {applied.length === 0 && (
              <div className="restore-empty-block">
                <span aria-hidden="true">✿</span>
                <p>No active tweaks. Your system is exactly as Flower found it.</p>
              </div>
            )}
            {applied.map((tweak) => (
              <div className="restore-side-row" key={tweak.id}>
                <span className="status-dot" />
                <span className="restore-side-name">{tweak.name}</span>
                <button
                  type="button"
                  className="mini-action"
                  onClick={() => void revertOne(tweak)}
                  disabled={Boolean(busy)}
                >
                  {busy === tweak.id ? '…' : 'Revert'}
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-danger btn-block"
            onClick={() => setRevertConfirm(true)}
            disabled={applied.length === 0 || Boolean(busy)}
          >
            Restore everything
          </button>
          <p className="restore-foot">Restores run in reverse order.</p>
        </aside>
      </div>

      <Modal
        open={clearConfirm}
        eyebrow="ACTIVITY"
        title="Clear the local log?"
        onClose={() => setClearConfirm(false)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setClearConfirm(false)}>
              Keep log
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void clearLog()} disabled={Boolean(busy)}>
              {busy === 'clear' ? 'Clearing…' : 'Clear log'}
            </button>
          </>
        }
      >
        <p className="modal-lede">
          This removes all {data.log.length} entries from this PC. Tunnels, tunings and restore
          points are not affected.
        </p>
      </Modal>

      <Modal
        open={revertConfirm}
        eyebrow="RESTORE"
        title="Restore every tweak?"
        onClose={() => setRevertConfirm(false)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setRevertConfirm(false)}>
              Keep changes
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void revertAll()} disabled={Boolean(busy)}>
              {busy === 'revert-all' ? 'Restoring…' : 'Restore everything'}
            </button>
          </>
        }
      >
        <p className="modal-lede">
          Flower will put back the previous power plan, registry values and DNS servers for all{' '}
          {applied.length} active tweaks.
        </p>
      </Modal>
    </div>
  );
}
