import { useState } from 'react';
import type { BootstrapData, Settings } from '../../shared/types';
import type { ToastTone } from '../components/ToastStack';
import { Icon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { PageHead } from '../components/PageHead';
import { Toggle } from '../components/Toggle';
import { api } from '../lib/bridge';
import { errorMessage, formatBytes } from '../lib/format';

interface SettingsProps {
  data: BootstrapData;
  refresh: () => Promise<void>;
  notify: (message: string, tone?: ToastTone) => void;
}

const INTERVALS = [
  { value: 1000, label: '1s' },
  { value: 2000, label: '2s' },
  { value: 5000, label: '5s' }
];

export function SettingsPage({ data, refresh, notify }: SettingsProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'none' | 'clear' | 'revert'>('none');

  const settings = data.settings;
  const applied = data.tweaks.filter((tweak) => tweak.applied).length;

  const update = async (patch: Partial<Settings>) => {
    setBusy('settings');
    try {
      await api.setSettings(patch);
      await refresh();
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const elevate = async () => {
    setBusy('elevate');
    try {
      const result = await api.relaunchAdmin();
      notify(result.message, result.ok ? 'ok' : 'error');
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
      setConfirm('none');
      notify('Activity log cleared.', 'ok');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const revertAll = async () => {
    setBusy('revert');
    try {
      const result = await api.revertAll();
      notify(result.message, result.ok ? 'ok' : 'error');
      if (result.changed) await refresh();
      setConfirm('none');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const open = (url: string) => api.openExternal(url);

  return (
    <div className="page settings">
      <PageHead
        kicker="PREFERENCES"
        title={
          <>
            Make it <em>yours.</em>
          </>
        }
        sub="Local behaviour, Windows access and the machine Flower is working with. No account, no sync, no telemetry."
        actions={<span className="head-chip">LOCAL ONLY</span>}
      />

      <div className="settings-grid">
        <section className="glass settings-panel">
          <div className="settings-head">
            <span className="mono-label">GENERAL</span>
            <h2>Everyday behaviour.</h2>
          </div>

          <div className="setting-row">
            <div className="setting-copy">
              <strong>Ambient motion</strong>
              <span>The drifting petal field behind the glass. Turn it off to save a little GPU.</span>
            </div>
            <Toggle
              checked={settings.ambientMotion}
              onChange={(next) => void update({ ambientMotion: next })}
              disabled={Boolean(busy)}
              label="Ambient motion"
            />
          </div>

          <div className="setting-row">
            <div className="setting-copy">
              <strong>Start with Windows</strong>
              <span>
                {data.info.isWindows && !data.info.demo
                  ? 'Launch Flower when you sign in. Windows will ask for elevation each time.'
                  : 'Available in the packaged Windows build.'}
              </span>
            </div>
            <Toggle
              checked={settings.startWithWindows}
              onChange={(next) => void update({ startWithWindows: next })}
              disabled={!data.info.isWindows || data.info.demo || Boolean(busy)}
              label="Start with Windows"
            />
          </div>

          <div className="setting-row is-stack">
            <div className="setting-copy">
              <strong>Telemetry sample rate</strong>
              <span>How often the live core refreshes. Slower sampling uses less CPU.</span>
            </div>
            <div className="segmented">
              {INTERVALS.map((interval) => (
                <button
                  type="button"
                  key={interval.value}
                  className={`segmented-item${settings.sampleInterval === interval.value ? ' is-active' : ''}`}
                  onClick={() => void update({ sampleInterval: interval.value })}
                  aria-pressed={settings.sampleInterval === interval.value}
                  disabled={Boolean(busy)}
                >
                  {interval.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="glass settings-panel">
          <div className="settings-head">
            <span className="mono-label">SYSTEM</span>
            <h2>Windows access.</h2>
          </div>

          <div className={`admin-state${data.info.isAdmin ? ' is-on' : ''}`}>
            <span className="admin-orb" aria-hidden="true">
              ✿
            </span>
            <div className="admin-copy">
              <div className="admin-title">
                {data.info.isAdmin ? 'Administrator' : 'Standard user'}
                <span className={`chip ${data.info.isAdmin ? 'c-live' : 'c-new'}`}>
                  {data.info.isAdmin ? 'ELEVATED' : 'LIMITED'}
                </span>
              </div>
              <p>
                {data.info.isAdmin
                  ? 'Flower can read and restore the Windows keys used by the optimizer.'
                  : 'Tuning is disabled until Flower is relaunched with administrator rights.'}
              </p>
            </div>
          </div>

          {!data.info.isAdmin && data.info.isWindows && !data.info.demo && (
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => void elevate()}
              disabled={Boolean(busy)}
            >
              <Icon name="shield" size={15} />
              Relaunch as administrator
            </button>
          )}

          <dl className="sys-list">
            <div>
              <dt>PROCESSOR</dt>
              <dd>{data.info.cpu}</dd>
            </div>
            <div>
              <dt>GRAPHICS</dt>
              <dd>{data.info.gpu}</dd>
            </div>
            <div>
              <dt>OPERATING SYSTEM</dt>
              <dd>{data.info.os}</dd>
            </div>
            <div>
              <dt>MEMORY</dt>
              <dd>{formatBytes(data.info.memTotal, 0)}</dd>
            </div>
            <div>
              <dt>HOSTNAME</dt>
              <dd>{data.info.hostname}</dd>
            </div>
            <div>
              <dt>BUILD</dt>
              <dd>
                {data.info.arch.toUpperCase()} · {data.info.platform} · v{data.info.version}
              </dd>
            </div>
          </dl>
        </section>

        <section className="glass settings-panel">
          <div className="settings-head">
            <span className="mono-label">DATA</span>
            <h2>Keep it clean.</h2>
          </div>

          <div className="data-row">
            <div className="setting-copy">
              <strong>Activity log</strong>
              <span>{data.log.length} local entries. Private keys are never written to it.</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setConfirm('clear')}
              disabled={data.log.length === 0 || Boolean(busy)}
            >
              Clear
            </button>
          </div>

          <div className="data-row">
            <div className="setting-copy">
              <strong>Restore points</strong>
              <span>{applied} active tweaks with saved previous values.</span>
            </div>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => setConfirm('revert')}
              disabled={applied === 0 || Boolean(busy)}
            >
              Restore all
            </button>
          </div>

          <p className="settings-note">
            Tunnel files live in Flower's local app data. Removing a tunnel deletes its file; the
            rest of your system is untouched.
          </p>
        </section>

        <section className="glass settings-panel">
          <div className="settings-head">
            <span className="mono-label">ABOUT</span>
            <h2>Flower / Performance Pack.</h2>
          </div>

          <div className="about-mark" aria-hidden="true">
            ✿
          </div>
          <p className="about-copy">
            Version {data.info.version} for Windows 10 and 11 x64. Built by Flower. The optimizer
            stores local backups, the VPN page drives the official WireGuard client, and nothing
            leaves this machine except a 1.1.1.1 latency probe.
          </p>
          <div className="about-chips">
            <span className="chip">UNSIGNED BUILD</span>
            <span className="chip">NO TELEMETRY</span>
            <span className="chip">NO ACCOUNT</span>
          </div>

          <div className="link-list">
            <button type="button" className="link-row" onClick={() => open('https://voracheez.xyz')}>
              <span>
                <strong>voracheez.xyz</strong>
                <small>Flower's home on the web</small>
              </span>
              <Icon name="external" size={15} />
            </button>
            <button
              type="button"
              className="link-row"
              onClick={() => open('https://github.com/grahamhacky/Flower-performance-pack')}
            >
              <span>
                <strong>Source repository</strong>
                <small>github.com/grahamhacky/Flower-performance-pack</small>
              </span>
              <Icon name="external" size={15} />
            </button>
            <button
              type="button"
              className="link-row"
              onClick={() => open('https://github.com/grahamhacky/Flower-performance-pack/releases')}
            >
              <span>
                <strong>Releases</strong>
                <small>Installers and changelog</small>
              </span>
              <Icon name="external" size={15} />
            </button>
            <button type="button" className="link-row" onClick={() => api.openWireGuardInstall()}>
              <span>
                <strong>WireGuard for Windows</strong>
                <small>Required for VPN tunnels</small>
              </span>
              <Icon name="external" size={15} />
            </button>
          </div>

          <p className="settings-fineprint">
            The Windows executable is not code-signed. SmartScreen may show a warning on first run;
            verify the SHA-256 checksum published with the release.
          </p>
        </section>
      </div>

      <Modal
        open={confirm === 'clear'}
        eyebrow="DATA"
        title="Clear the activity log?"
        onClose={() => setConfirm('none')}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirm('none')}>
              Keep log
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void clearLog()} disabled={Boolean(busy)}>
              {busy === 'clear' ? 'Clearing…' : 'Clear log'}
            </button>
          </>
        }
      >
        <p className="modal-lede">All {data.log.length} local log entries will be removed. Tunnels and tweaks are not affected.</p>
      </Modal>

      <Modal
        open={confirm === 'revert'}
        eyebrow="RESTORE"
        title="Restore every tweak?"
        onClose={() => setConfirm('none')}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirm('none')}>
              Keep changes
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void revertAll()} disabled={Boolean(busy)}>
              {busy === 'revert' ? 'Restoring…' : 'Restore everything'}
            </button>
          </>
        }
      >
        <p className="modal-lede">
          Flower will put back the previous power plan, registry values and DNS servers for all{' '}
          {applied} active tweaks.
        </p>
      </Modal>
    </div>
  );
}
