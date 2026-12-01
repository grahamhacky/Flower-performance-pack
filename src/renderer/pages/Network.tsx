import { useEffect, useState } from 'react';
import type { BootstrapData, TunnelInfo, VpnSnapshot } from '../../shared/types';
import type { ToastTone } from '../components/ToastStack';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { PageHead } from '../components/PageHead';
import { Sparkline } from '../components/Sparkline';
import { api } from '../lib/bridge';
import { errorMessage, formatRelative } from '../lib/format';

interface NetworkProps {
  data: BootstrapData;
  refresh: () => Promise<void>;
  notify: (message: string, tone?: ToastTone) => void;
}

interface TunnelForm {
  name: string;
  serverPublicKey: string;
  endpoint: string;
  address: string;
  dns: string;
  allowedIps: string;
  keepalive: string;
}

const EMPTY_FORM: TunnelForm = {
  name: '',
  serverPublicKey: '',
  endpoint: '',
  address: '10.66.66.2/32',
  dns: '1.1.1.1',
  allowedIps: '0.0.0.0/0, ::/0',
  keepalive: '25'
};

export function Network({ data, refresh, notify }: NetworkProps) {
  const [snapshot, setSnapshot] = useState<VpnSnapshot>(data.vpn);
  const [selectedId, setSelectedId] = useState<string | null>(
    data.vpn.active ?? data.vpn.tunnels[0]?.id ?? null
  );
  const [latency, setLatency] = useState<number | null>(data.vpn.latency);
  const [history, setHistory] = useState<number[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<TunnelForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<TunnelInfo | null>(null);

  useEffect(() => {
    let alive = true;
    let inFlight = false;
    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const [next, ms] = await Promise.all([api.getVpn(), api.measureLatency()]);
        if (!alive) return;
        setSnapshot(next);
        if (ms !== null) {
          setLatency(ms);
          setHistory((previous) => [...previous.slice(-39), ms]);
        }
      } catch {
        /* status polling stays quiet */
      } finally {
        inFlight = false;
      }
    };
    void tick();
    const timer = window.setInterval(tick, 5000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    setSnapshot(data.vpn);
  }, [data.vpn]);

  useEffect(() => {
    if (snapshot.tunnels.length === 0) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    if (!selectedId || !snapshot.tunnels.some((tunnel) => tunnel.id === selectedId)) {
      setSelectedId(snapshot.active ?? snapshot.tunnels[0].id);
    }
  }, [snapshot, selectedId]);

  const selected = snapshot.tunnels.find((tunnel) => tunnel.id === selectedId) ?? null;
  const online = Boolean(selected?.connected);
  const latencyStats = history.length
    ? {
        min: Math.round(Math.min(...history)),
        avg: Math.round(history.reduce((total, value) => total + value, 0) / history.length),
        max: Math.round(Math.max(...history))
      }
    : null;

  const sync = async () => {
    const next = await api.getVpn().catch(() => null);
    if (next) setSnapshot(next);
    try {
      await refresh();
    } catch {
      /* keep the page-local snapshot; the app data catches up on the next refresh */
    }
  };

  const connect = async () => {
    if (!selected) return;
    setBusy('connect');
    try {
      const result = await api.connectTunnel(selected.id);
      notify(result.message, result.ok ? 'ok' : 'error');
      await sync();
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async () => {
    setBusy('disconnect');
    try {
      const result = await api.disconnectTunnel();
      notify(result.message, result.ok ? 'ok' : 'error');
      await sync();
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const importConf = async () => {
    setBusy('import');
    try {
      const result = await api.importTunnel();
      if (!result.canceled) notify(result.message, result.ok ? 'ok' : 'error');
      if (result.changed) await sync();
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!removeTarget) return;
    setBusy('remove');
    try {
      const result = await api.removeTunnel(removeTarget.id);
      notify(result.message, result.ok ? 'ok' : 'error');
      if (result.changed) await sync();
      setRemoveTarget(null);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const rescan = async () => {
    setBusy('rescan');
    try {
      const next = await api.rescanVpn();
      setSnapshot(next);
      await refresh().catch(() => undefined);
      notify(next.installed ? 'WireGuard is ready.' : 'WireGuard for Windows was not found.', next.installed ? 'ok' : 'info');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  };

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setCreatedKey(null);
    setCreateOpen(true);
  };

  const submitCreate = async () => {
    setCreating(true);
    setFormError(null);
    try {
      const result = await api.createTunnel({
        name: form.name,
        serverPublicKey: form.serverPublicKey,
        endpoint: form.endpoint,
        address: form.address,
        dns: form.dns,
        allowedIps: form.allowedIps,
        persistentKeepalive: Number(form.keepalive)
      });
      if (!result.ok) {
        setFormError(result.message);
        return;
      }
      setCreatedKey(result.publicKey ?? null);
      notify(result.message, 'ok');
      await sync();
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setCreating(false);
    }
  };

  const copyKey = () => {
    if (!createdKey) return;
    api.copyText(createdKey);
    notify('Public key copied to the clipboard.', 'ok');
  };

  return (
    <div className="page network">
      <PageHead
        kicker="PRIVATE ROUTE"
        title={
          <>
            Own the <em>route.</em>
          </>
        }
        sub="Flower is a control surface for WireGuard on Windows. Your configs, your keys, your server — no subscription and no middleman."
        actions={<span className="head-chip">WIREGUARD NATIVE</span>}
      />

      {!snapshot.installed && (
        <div className="notice glass is-warn">
          <span className="notice-icon">
            <Icon name="alert" size={18} />
          </span>
          <div className="notice-copy">
            <strong>WireGuard for Windows not detected</strong>
            <span>Install the official client, then rescan. Flower will manage the tunnels through it.</span>
          </div>
          <div className="notice-actions">
            <button type="button" className="btn btn-glass btn-sm" onClick={() => void rescan()} disabled={Boolean(busy)}>
              Rescan
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => api.openWireGuardInstall()}>
              Get WireGuard
            </button>
          </div>
        </div>
      )}

      <div className="vpn-grid">
        <section className="tunnel-hero glass">
          <div className="tunnel-hero-head">
            <span className="mono-label">SELECTED TUNNEL</span>
            <span className={`chip ${online ? 'c-live' : 'c-soon'}`}>
              <i />
              {online ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>

          {selected ? (
            <>
              <div className="tunnel-focus">
                <div className={`tunnel-orb${online ? ' is-on' : ''}`} aria-hidden="true">
                  <span>✿</span>
                  <i />
                </div>
                <div className="tunnel-identity">
                  <h2>{selected.name}</h2>
                  <p className="mono">{selected.endpoint}</p>
                  <span className="tunnel-last">
                    {selected.lastUsed ? `Last used ${formatRelative(selected.lastUsed)}` : 'Not connected yet'}
                  </span>
                </div>
              </div>

              <div className="tunnel-facts">
                <div>
                  <span>INTERFACE</span>
                  <strong>{selected.address}</strong>
                </div>
                <div>
                  <span>DNS</span>
                  <strong>{selected.dns}</strong>
                </div>
                <div>
                  <span>ALLOWED IPS</span>
                  <strong>{selected.allowedIps}</strong>
                </div>
              </div>

              <div className="tunnel-actions">
                <button
                  type="button"
                  className={`btn ${online ? 'btn-glass' : 'btn-primary'} btn-wide`}
                  onClick={() => void (online ? disconnect() : connect())}
                  disabled={Boolean(busy) || (!snapshot.installed && !online)}
                >
                  {busy === 'connect' || busy === 'disconnect'
                    ? 'Working…'
                    : online
                      ? 'Disconnect tunnel'
                      : 'Connect tunnel'}
                  <Icon name="power" size={16} />
                </button>
                <button type="button" className="btn btn-glass" onClick={openCreate}>
                  <Icon name="copy" size={15} />
                  New tunnel
                </button>
              </div>
            </>
          ) : (
            <EmptyState
              title="No tunnel selected"
              body="Import a WireGuard .conf file or create a client tunnel with a server public key."
            >
              <button type="button" className="btn btn-primary" onClick={() => void importConf()} disabled={Boolean(busy)}>
                <Icon name="download" size={15} />
                Import config
              </button>
              <button type="button" className="btn btn-glass" onClick={openCreate}>
                New tunnel
              </button>
            </EmptyState>
          )}
        </section>

        <aside className="latency-panel glass">
          <div className="latency-head">
            <span className="mono-label">ROUTE LATENCY</span>
            <span className="core-sample">
              <span className="status-dot" />
              LIVE
            </span>
          </div>
          <div className="latency-number">
            {latency ?? '—'}
            <small>ms</small>
          </div>
          <Sparkline values={history} color="#8fd0ff" height={86} maxValue={60} />
          <div className="latency-stats">
            <div>
              <span>MIN</span>
              <strong>{latencyStats ? <>{latencyStats.min}<small>ms</small></> : '—'}</strong>
            </div>
            <div>
              <span>AVG</span>
              <strong>{latencyStats ? <>{latencyStats.avg}<small>ms</small></> : '—'}</strong>
            </div>
            <div>
              <span>MAX</span>
              <strong>{latencyStats ? <>{latencyStats.max}<small>ms</small></> : '—'}</strong>
            </div>
          </div>
          <div className="latency-foot">
            <span>ICMP · 1.1.1.1</span>
            <span>5s interval</span>
          </div>
          <p className="latency-note">
            Measured from this machine while the Network page is open. A tunnel adds its own hop.
          </p>
        </aside>
      </div>

      <div className="network-grid">
        <section className="glass tunnel-list-panel">
          <div className="panel-head tunnel-list-head">
            <div>
              <span className="mono-label">TUNNELS</span>
              <h2>Your routes.</h2>
            </div>
            <div className="tunnel-tools">
              <button
                type="button"
                className="btn btn-glass btn-sm"
                onClick={() => void importConf()}
                disabled={Boolean(busy)}
              >
                <Icon name="download" size={14} />
                Import .conf
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
                <Icon name="copy" size={14} />
                New
              </button>
            </div>
          </div>

          {snapshot.tunnels.length === 0 ? (
            <EmptyState
              glyph="❀"
              title="No tunnels yet"
              body="Flower stores configs locally and hands them to WireGuard when you connect."
            />
          ) : (
            <div className="tunnel-list">
              {snapshot.tunnels.map((tunnel) => (
                <div
                  className={`tunnel-row${selectedId === tunnel.id ? ' is-selected' : ''}`}
                  key={tunnel.id}
                >
                  <button
                    type="button"
                    className="tunnel-select"
                    onClick={() => setSelectedId(tunnel.id)}
                    aria-pressed={selectedId === tunnel.id}
                  >
                    <span className={`radio-dot${selectedId === tunnel.id ? ' is-on' : ''}`} />
                    <span className="tunnel-row-copy">
                      <strong>{tunnel.name}</strong>
                      <small>{tunnel.endpoint}</small>
                    </span>
                    <span className={`chip ${tunnel.connected ? 'c-live' : 'c-soon'}`}>
                      {tunnel.connected ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="icon-button is-danger"
                    aria-label={`Remove ${tunnel.name}`}
                    onClick={() => setRemoveTarget(tunnel)}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="glass vpn-info">
          <div className="vpn-info-mark" aria-hidden="true">
            ✿
          </div>
          <span className="mono-label">BRING YOUR OWN ROUTE</span>
          <h2>Three steps, one client.</h2>
          <ol>
            <li>
              <span>01</span> Install WireGuard for Windows.
            </li>
            <li>
              <span>02</span> Import a .conf or create a tunnel with your server's public key.
            </li>
            <li>
              <span>03</span> Select the route and connect. Flower installs the tunnel service.
            </li>
          </ol>
          <p>
            Flower does not sell, bundle or operate VPN servers. Use a config from your provider or
            your own WireGuard host.
          </p>
          <div className="vpn-info-actions">
            <button type="button" className="text-button" onClick={() => api.openWireGuardInstall()}>
              WireGuard download
              <Icon name="external" size={13} />
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() =>
                api.openExternal('https://github.com/grahamhacky/Flower-performance-pack')
              }
            >
              Setup guide
              <Icon name="external" size={13} />
            </button>
          </div>
        </aside>
      </div>

      <Modal
        open={createOpen}
        eyebrow="NEW TUNNEL"
        title={createdKey ? 'Tunnel saved.' : 'Create a client tunnel'}
        onClose={() => setCreateOpen(false)}
        wide
        footer={
          createdKey ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={copyKey}>
                <Icon name="copy" size={14} />
                Copy public key
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(false)}>
                Done
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setCreateOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void submitCreate()}
                disabled={creating}
              >
                {creating ? 'Saving…' : 'Save tunnel'}
              </button>
            </>
          )
        }
      >
        {createdKey ? (
          <div className="created-panel">
            <p className="modal-lede">
              Add this public key to the server's peer list before connecting. The private key was
              generated locally and stays in the tunnel file on this PC.
            </p>
            <div className="key-box">
              <code>{createdKey}</code>
            </div>
            <p className="modal-note">
              Then select the tunnel, connect, and verify the handshake in WireGuard if you need to
              confirm the server accepted the peer.
            </p>
          </div>
        ) : (
          <div className="tunnel-form">
            <p className="modal-lede">
              Flower generates the client keypair on save. Enter the server details exactly as your
              WireGuard host provides them.
            </p>
            <div className="form-grid">
              <label className="field">
                <span>NAME</span>
                <input
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Amsterdam edge"
                  maxLength={40}
                />
              </label>
              <label className="field">
                <span>ENDPOINT</span>
                <input
                  value={form.endpoint}
                  onChange={(event) => setForm({ ...form, endpoint: event.target.value })}
                  placeholder="vpn.example.com:51820"
                />
              </label>
              <label className="field is-full">
                <span>SERVER PUBLIC KEY</span>
                <input
                  value={form.serverPublicKey}
                  onChange={(event) => setForm({ ...form, serverPublicKey: event.target.value })}
                  placeholder="44-character base64 key"
                  spellCheck={false}
                />
              </label>
              <label className="field">
                <span>INTERFACE ADDRESS</span>
                <input
                  value={form.address}
                  onChange={(event) => setForm({ ...form, address: event.target.value })}
                  placeholder="10.66.66.2/32"
                />
              </label>
              <label className="field">
                <span>DNS</span>
                <input
                  value={form.dns}
                  onChange={(event) => setForm({ ...form, dns: event.target.value })}
                  placeholder="1.1.1.1"
                />
              </label>
              <label className="field is-full">
                <span>ALLOWED IPS</span>
                <input
                  value={form.allowedIps}
                  onChange={(event) => setForm({ ...form, allowedIps: event.target.value })}
                  placeholder="0.0.0.0/0, ::/0"
                />
              </label>
              <label className="field">
                <span>KEEPALIVE (SECONDS)</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={form.keepalive}
                  onChange={(event) => setForm({ ...form, keepalive: event.target.value })}
                />
              </label>
            </div>
            {formError && (
              <div className="form-error">
                <Icon name="alert" size={14} />
                {formError}
              </div>
            )}
            <p className="modal-note">
              Configs are written to Flower's local app data with a private-key file. Nothing is
              uploaded anywhere.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(removeTarget)}
        eyebrow="REMOVE TUNNEL"
        title={`Remove "${removeTarget?.name ?? ''}"?`}
        onClose={() => setRemoveTarget(null)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setRemoveTarget(null)}>
              Keep tunnel
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void remove()} disabled={Boolean(busy)}>
              {busy === 'remove' ? 'Removing…' : 'Remove tunnel'}
            </button>
          </>
        }
      >
        <p className="modal-lede">
          The local configuration file will be deleted. If the tunnel is connected, Flower
          disconnects it first.
        </p>
      </Modal>
    </div>
  );
}
