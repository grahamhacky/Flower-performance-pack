import { useState } from 'react';
import type { BootstrapData, TweakMeta } from '../../shared/types';
import { PROFILES, TWEAKS, TWEAK_GROUPS } from '../../shared/tweaks';
import type { ToastTone } from '../components/ToastStack';
import { Modal } from '../components/Modal';
import { PageHead } from '../components/PageHead';
import { Toggle } from '../components/Toggle';
import { Icon } from '../components/Icons';
import { api } from '../lib/bridge';
import { errorMessage } from '../lib/format';

interface OptimizerProps {
  data: BootstrapData;
  refresh: () => Promise<void>;
  notify: (message: string, tone?: ToastTone) => void;
}

export function Optimizer({ data, refresh, notify }: OptimizerProps) {
  const [selectedProfile, setSelectedProfile] = useState<'balanced' | 'competitive' | 'maximum'>(
    'competitive'
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [presetConfirm, setPresetConfirm] = useState(false);
  const [revertConfirm, setRevertConfirm] = useState(false);
  const [pendingTweak, setPendingTweak] = useState<TweakMeta | null>(null);

  const appliedTweaks = data.tweaks.filter((tweak) => tweak.applied);
  const appliedCount = appliedTweaks.length;
  const profile = PROFILES.find((entry) => entry.id === selectedProfile) ?? PROFILES[0];
  const hasControl = data.info.isAdmin || data.info.demo;
  const locked = Boolean(busy);

  const commitTweak = async (tweak: TweakMeta, next: boolean) => {
    setBusy(tweak.id);
    try {
      const result = next ? await api.applyTweak(tweak.id) : await api.revertTweak(tweak.id);
      notify(result.message, result.ok ? 'ok' : 'error');
      if (result.changed) await refresh();
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const toggleTweak = (tweak: TweakMeta, next: boolean) => {
    if (next && tweak.advanced) {
      setPendingTweak(tweak);
      return;
    }
    void commitTweak(tweak, next);
  };

  const applyPreset = async () => {
    setBusy('preset');
    try {
      const result = await api.applyProfile(profile.id);
      notify(result.message, result.ok ? 'ok' : 'error');
      if (result.changed) await refresh();
      setPresetConfirm(false);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const restoreAll = async () => {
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

  const elevate = async () => {
    try {
      const result = await api.relaunchAdmin();
      notify(result.message, result.ok ? 'ok' : 'error');
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  };

  return (
    <div className="page optimizer">
      <PageHead
        kicker="SYSTEM TUNING"
        title={
          <>
            Tune the <em>machine.</em>
          </>
        }
        sub="Ten reversible changes, grouped by what they touch. Every action records the exact previous value first."
        actions={
          <>
            <span className="head-chip">
              {appliedCount}/{data.tweaks.length} ACTIVE
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setRevertConfirm(true)}
              disabled={appliedCount === 0 || locked}
            >
              Revert all
            </button>
          </>
        }
      />

      {!hasControl && (
        <div className="notice glass is-warn">
          <span className="notice-icon">
            <Icon name="lock" size={18} />
          </span>
          <div className="notice-copy">
            <strong>Administrator access required</strong>
            <span>Windows tuning needs an elevated process. Relaunch Flower to enable the toggles.</span>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void elevate()}>
            Relaunch as admin
          </button>
        </div>
      )}

      {data.backups.pendingRestart && (
        <div className="notice glass is-gold">
          <span className="notice-icon">
            <Icon name="refresh" size={18} />
          </span>
          <div className="notice-copy">
            <strong>Restart pending</strong>
            <span>One or more active tweaks take effect after Windows restarts. Everything stays reversible.</span>
          </div>
          <span className="chip chip-warn">RESTART TO FINISH</span>
        </div>
      )}

      <section className="profile-panel glass">
        <div className="profile-head">
          <div>
            <span className="mono-label">PROFILES</span>
            <h2>Pick a posture.</h2>
          </div>
          <span className="profile-hint">Presets only add tweaks — they never stack duplicates.</span>
        </div>

        <div className="profile-grid">
          {PROFILES.map((entry, index) => (
            <button
              type="button"
              key={entry.id}
              className={`profile-card${selectedProfile === entry.id ? ' is-selected' : ''}`}
              onClick={() => setSelectedProfile(entry.id)}
              aria-pressed={selectedProfile === entry.id}
            >
              <span className="profile-index">0{index + 1}</span>
              <span className="profile-name">{entry.name}</span>
              <span className="profile-tagline">{entry.tagline}</span>
              <span className="profile-meta">
                {entry.tweaks.length} TWEAKS
                {entry.restart ? ' · RESTART' : ' · NO RESTART'}
              </span>
            </button>
          ))}
        </div>

        <div className="profile-apply">
          <p>{profile.description}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setPresetConfirm(true)}
            disabled={!hasControl || locked}
          >
            {busy === 'preset' ? 'Applying…' : `Apply ${profile.name}`}
            <Icon name="arrow" size={16} />
          </button>
        </div>
      </section>

      <div className="optimizer-grid">
        <div className="tweak-stack">
          {TWEAK_GROUPS.map((group) => {
            const groupTweaks = data.tweaks.filter((tweak) => tweak.group === group.id);
            const groupApplied = groupTweaks.filter((tweak) => tweak.applied).length;
            return (
              <section className="tweak-group glass" key={group.id}>
                <div className="tweak-group-head">
                  <div>
                    <span className="mono-label">{group.label.toUpperCase()}</span>
                    <p>{group.caption}</p>
                  </div>
                  <span className="group-count">
                    {groupApplied}/{groupTweaks.length}
                  </span>
                </div>
                <div className="tweak-rows">
                  {groupTweaks.map((tweak) => (
                    <div
                      className={`tweak-row${tweak.applied ? ' is-applied' : ''}`}
                      key={tweak.id}
                    >
                      <span className="tweak-status" aria-hidden="true" />
                      <div className="tweak-copy">
                        <div className="tweak-title">
                          {tweak.name}
                          {tweak.requiresRestart && <span className="chip chip-warn">RESTART</span>}
                        </div>
                        <p>{tweak.blurb}</p>
                      </div>
                      <Toggle
                        checked={tweak.applied}
                        onChange={(next) => toggleTweak(tweak, next)}
                        disabled={!tweak.available || locked}
                        label={`${tweak.applied ? 'Disable' : 'Enable'} ${tweak.name}`}
                      />
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        <aside className="optimizer-aside">
          <section className="glass restore-card">
            <div className="restore-top">
              <span className="mono-label">RESTORE POINTS</span>
              <span className="restore-count">{appliedCount}</span>
            </div>
            <p className="restore-copy">
              Each tweak stores the exact registry, power-plan or DNS value from before it changed
              anything. Restoring puts them back in reverse order.
            </p>
            <div className="restore-list">
              {appliedTweaks.length === 0 && <span className="restore-empty">No tweaks applied yet.</span>}
              {appliedTweaks.map((tweak) => (
                <div className="restore-item" key={tweak.id}>
                  <span className="status-dot" />
                  <span>{tweak.name}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-glass btn-block"
              onClick={() => setRevertConfirm(true)}
              disabled={appliedCount === 0 || locked}
            >
              Restore everything
            </button>
          </section>

          <section className="glass aside-note">
            <span className="mono-label">GOOD TO KNOW</span>
            <ul>
              <li>Flower asks for administrator rights because Windows requires them for these keys.</li>
              <li>Restart-marked tweaks are staged now and take effect on the next boot.</li>
              <li>Nothing here touches game files, saves or anti-cheat.</li>
            </ul>
          </section>
        </aside>
      </div>

      <Modal
        open={presetConfirm}
        eyebrow="PROFILE"
        title={`Apply the ${profile.name} profile?`}
        onClose={() => setPresetConfirm(false)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setPresetConfirm(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void applyPreset()}
              disabled={Boolean(busy)}
            >
              {busy === 'preset' ? 'Applying…' : `Apply ${profile.name}`}
            </button>
          </>
        }
      >
        <p className="modal-lede">{profile.description}</p>
        <div className="modal-tweak-list">
          {TWEAKS.filter((tweak) => profile.tweaks.includes(tweak.id)).map((tweak) => (
            <div className="modal-tweak" key={tweak.id}>
              <span className="status-dot" />
              <span>{tweak.name}</span>
              {tweak.requiresRestart && <span className="chip chip-warn">RESTART</span>}
            </div>
          ))}
        </div>
        <p className="modal-note">Already-active tweaks are skipped. Your restore points stay intact.</p>
      </Modal>

      <Modal
        open={Boolean(pendingTweak)}
        eyebrow="ADVANCED TWEAK"
        title={pendingTweak?.name ?? 'Advanced tweak'}
        onClose={() => setPendingTweak(null)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setPendingTweak(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (!pendingTweak) return;
                const target = pendingTweak;
                setPendingTweak(null);
                void commitTweak(target, true);
              }}
            >
              Apply tweak
            </button>
          </>
        }
      >
        <p className="modal-lede">{pendingTweak?.blurb}</p>
        <p className="modal-note">
          This is an advanced change. Flower backs up the previous values first, so “Restore
          everything” can put them back.
          {pendingTweak?.requiresRestart ? ' A Windows restart is required to finish.' : ''}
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
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void restoreAll()}
              disabled={Boolean(busy)}
            >
              {busy === 'revert-all' ? 'Restoring…' : 'Restore everything'}
            </button>
          </>
        }
      >
        <p className="modal-lede">
          Flower will put back the previous power plan, registry values and DNS servers for all{' '}
          {appliedCount} active tweaks.
        </p>
        <p className="modal-note">Any reboot-marked change is cancelled on the next boot.</p>
      </Modal>
    </div>
  );
}
