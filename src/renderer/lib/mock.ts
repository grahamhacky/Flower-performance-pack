import type { FlowerApi } from '../../shared/api';
import type {
  ActionResult,
  BootstrapData,
  LogEntry,
  LogLevel,
  LogScope,
  Metrics,
  NewTunnelInput,
  PriorityLevel,
  ProcessInfo,
  ProfileId,
  Settings,
  TunnelCreated,
  TunnelInfo,
  TweakId,
  TweakStatus,
  VpnSnapshot
} from '../../shared/types';
import { PROFILES, TWEAKS } from '../../shared/tweaks';
import { isCriticalProcess } from '../../shared/processes';

const wait = (ms = 360) => new Promise((resolve) => setTimeout(resolve, ms));
const startedAt = Date.now();
const MEMORY = 32 * 1024 ** 3;

let sequence = 1;
let settings: Settings = {
  startWithWindows: false,
  ambientMotion: true,
  sampleInterval: 1000
};
const applied = new Set<TweakId>(['power-plan', 'game-mode', 'game-dvr', 'visual-effects']);
const logs: LogEntry[] = [];
let processes: ProcessInfo[] = [
  { pid: 4820, name: 'Overwatch.exe', cpu: 41.8, mem: 18.4, user: 'graham' },
  { pid: 2216, name: 'chrome.exe', cpu: 9.6, mem: 7.9, user: 'graham' },
  { pid: 8452, name: 'Discord.exe', cpu: 4.2, mem: 3.1, user: 'graham' },
  { pid: 3120, name: 'steam.exe', cpu: 2.8, mem: 1.7, user: 'graham' },
  { pid: 10244, name: 'Spotify.exe', cpu: 1.9, mem: 2.2, user: 'graham' },
  { pid: 994, name: 'csrss.exe', cpu: 0.6, mem: 0.2, user: 'SYSTEM' },
  { pid: 3784, name: 'explorer.exe', cpu: 0.4, mem: 1.1, user: 'graham' },
  { pid: 7760, name: 'Flower Performance Pack.exe', cpu: 0.3, mem: 0.9, user: 'graham' },
  { pid: 6132, name: 'svchost.exe', cpu: 0.2, mem: 0.6, user: 'SYSTEM' },
  { pid: 1832, name: 'OneDrive.exe', cpu: 0.2, mem: 0.8, user: 'graham' },
  { pid: 4620, name: 'nvidia share.exe', cpu: 0.1, mem: 0.5, user: 'graham' }
];
let tunnels: TunnelInfo[] = [
  {
    id: 'preview-ams',
    name: 'Amsterdam edge',
    endpoint: '198.51.100.24:51820',
    address: '10.66.66.2/32',
    dns: '1.1.1.1',
    allowedIps: '0.0.0.0/0, ::/0',
    connected: false,
    createdAt: startedAt - 86_400_000 * 12,
    lastUsed: startedAt - 3_600_000
  },
  {
    id: 'preview-fra',
    name: 'Frankfurt edge',
    endpoint: '198.51.100.31:51820',
    address: '10.66.66.6/32',
    dns: '1.1.1.1',
    allowedIps: '0.0.0.0/0, ::/0',
    connected: false,
    createdAt: startedAt - 86_400_000 * 4,
    lastUsed: null
  }
];
let activeTunnel: string | null = null;
let latency = 19;
let tunnelSequence = 1;

function pushLog(scope: LogScope, level: LogLevel, message: string, ts = Date.now()): void {
  logs.push({ id: `preview-${sequence}`, ts, scope, level, message });
  sequence += 1;
  if (logs.length > 300) logs.shift();
}

pushLog('system', 'ok', 'Flower Performance Pack v1.0.0 started.', startedAt - 42 * 60_000);
pushLog('tweak', 'ok', 'Applied Windows Game Mode.', startedAt - 40 * 60_000);
pushLog('tweak', 'ok', 'Applied Game DVR background capture.', startedAt - 39 * 60_000);
pushLog('tweak', 'ok', 'Applied best-performance visuals.', startedAt - 38 * 60_000);
pushLog('vpn', 'info', 'Imported WireGuard tunnel "Amsterdam edge".', startedAt - 26 * 60_000);
pushLog('system', 'ok', 'Flushed the DNS resolver cache.', startedAt - 9 * 60_000);
pushLog('tweak', 'ok', 'Applied Ultimate performance power plan.', startedAt - 6 * 60_000);

function tweakStatuses(): TweakStatus[] {
  return TWEAKS.map((tweak) => ({
    ...tweak,
    applied: applied.has(tweak.id),
    available: true
  }));
}

function snapshot(): VpnSnapshot {
  return {
    installed: true,
    path: 'C:\\Program Files\\WireGuard\\wireguard.exe',
    tunnels: tunnels.map((tunnel) => ({ ...tunnel, connected: activeTunnel === tunnel.id })),
    active: activeTunnel,
    latency
  };
}

function metrics(): Metrics {
  const seconds = Date.now() / 1000;
  return {
    ts: Date.now(),
    cpu: Math.min(96, Math.max(3, 31 + Math.sin(seconds / 2.7) * 9 + Math.sin(seconds / 0.9) * 3 + Math.random() * 4)),
    memUsed: MEMORY * 0.58 + Math.sin(seconds / 5) * MEMORY * 0.02 + Math.random() * MEMORY * 0.004,
    memTotal: MEMORY,
    down: 340_000 + Math.abs(Math.sin(seconds / 2.3)) * 1_450_000 + Math.random() * 190_000,
    up: 90_000 + Math.abs(Math.cos(seconds / 3.1)) * 320_000 + Math.random() * 60_000,
    uptime: 14 * 3600 + 22 * 60 + Math.floor(seconds % 60)
  };
}

function sampledProcesses(): ProcessInfo[] {
  return processes
    .map((process) => ({
      ...process,
      cpu: Math.max(0, Math.round((process.cpu + (Math.random() - 0.5) * 2.4) * 10) / 10),
      mem: Math.max(0, Math.round((process.mem + (Math.random() - 0.5) * 0.3) * 10) / 10)
    }))
    .sort((a, b) => b.cpu - a.cpu);
}

const mock: FlowerApi = {
  async bootstrap(): Promise<BootstrapData> {
    await wait(180);
    return {
      info: {
        version: '1.0.0',
        platform: 'win32',
        isWindows: true,
        isAdmin: true,
        demo: true,
        cpu: 'AMD Ryzen 7 7800X3D 8-Core Processor',
        cores: 16,
        memTotal: MEMORY,
        os: 'Windows 11 Pro 10.0.26200',
        build: '26200',
        gpu: 'NVIDIA GeForce RTX 4070',
        hostname: 'FLOWER-RIG',
        arch: 'x64'
      },
      tweaks: tweakStatuses(),
      vpn: snapshot(),
      log: [...logs],
      settings: { ...settings },
      backups: {
        tweaks: applied.size,
        pendingRestart: [...applied].some((id) =>
          Boolean(TWEAKS.find((tweak) => tweak.id === id)?.requiresRestart)
        )
      }
    };
  },

  async getMetrics(): Promise<Metrics> {
    return metrics();
  },

  async getTweaks(): Promise<TweakStatus[]> {
    return tweakStatuses();
  },

  async applyTweak(id: TweakId): Promise<ActionResult> {
    const tweak = TWEAKS.find((entry) => entry.id === id);
    if (!tweak) return { ok: false, message: 'Unknown tweak.' };
    if (applied.has(id)) return { ok: true, changed: false, message: `${tweak.name} is already applied.` };
    await wait(560);
    applied.add(id);
    pushLog('tweak', 'ok', `Applied ${tweak.name} (preview).`);
    return {
      ok: true,
      changed: true,
      message: tweak.requiresRestart
        ? `${tweak.name} applied. Restart Windows to finish (preview).`
        : `${tweak.name} applied (preview).`
    };
  },

  async revertTweak(id: TweakId): Promise<ActionResult> {
    const tweak = TWEAKS.find((entry) => entry.id === id);
    if (!tweak) return { ok: false, message: 'Unknown tweak.' };
    if (!applied.has(id)) return { ok: true, changed: false, message: `${tweak.name} is not applied.` };
    await wait(460);
    applied.delete(id);
    pushLog('tweak', 'ok', `Reverted ${tweak.name} (preview).`);
    return { ok: true, changed: true, message: `${tweak.name} reverted (preview).` };
  },

  async revertAll(): Promise<ActionResult> {
    await wait(800);
    const count = applied.size;
    applied.clear();
    pushLog('system', 'ok', `Restore all: ${count} tweaks restored (preview).`);
    return { ok: true, changed: count > 0, message: `${count} tweaks restored (preview).` };
  },

  async applyProfile(id: ProfileId): Promise<ActionResult> {
    const profile = PROFILES.find((entry) => entry.id === id);
    if (!profile) return { ok: false, message: 'Unknown profile.' };
    await wait(900);
    let changed = 0;
    for (const tweakId of profile.tweaks) {
      if (!applied.has(tweakId)) {
        applied.add(tweakId);
        changed += 1;
      }
    }
    pushLog('profile', 'ok', `${profile.name} profile applied (preview).`);
    return {
      ok: true,
      changed: changed > 0,
      message: changed
        ? `${changed} tweak${changed === 1 ? '' : 's'} applied (preview).${profile.restart ? ' Restart Windows to finish.' : ''}`
        : `${profile.name} is already fully applied.`
    };
  },

  async flushDns(): Promise<ActionResult> {
    await wait(500);
    pushLog('system', 'ok', 'Flushed the DNS resolver cache (preview).');
    return { ok: true, changed: true, message: 'DNS resolver cache flushed (preview).' };
  },

  async getProcesses(): Promise<ProcessInfo[]> {
    return sampledProcesses();
  },

  async setPriority(pid: number, level: PriorityLevel): Promise<ActionResult> {
    const target = processes.find((process) => process.pid === pid);
    if (!target) return { ok: false, message: 'That process is no longer running.' };
    await wait(260);
    pushLog('system', 'ok', `Set ${target.name} priority to ${level} (preview).`);
    return { ok: true, changed: true, message: `${target.name} priority set to ${level} (preview).` };
  },

  async killProcess(pid: number): Promise<ActionResult> {
    const target = processes.find((process) => process.pid === pid);
    if (!target) return { ok: false, message: 'That process is no longer running.' };
    if (pid === 7760) return { ok: false, message: 'Flower cannot close itself.' };
    if (isCriticalProcess(target.name)) {
      return { ok: false, message: `${target.name} is a protected system process.` };
    }
    await wait(420);
    processes = processes.filter((process) => process.pid !== pid);
    pushLog('system', 'ok', `Closed ${target.name} (preview).`);
    return { ok: true, changed: true, message: `${target.name} closed (preview).` };
  },

  async getVpn(): Promise<VpnSnapshot> {
    return snapshot();
  },

  async rescanVpn(): Promise<VpnSnapshot> {
    await wait(600);
    return snapshot();
  },

  async importTunnel(): Promise<ActionResult> {
    await wait(700);
    if (tunnels.some((tunnel) => tunnel.name === 'Tokyo edge')) {
      return { ok: false, message: 'That preview tunnel is already imported.' };
    }
    tunnels = [
      ...tunnels,
      {
        id: `preview-tokyo-${tunnelSequence}`,
        name: 'Tokyo edge',
        endpoint: '198.51.100.77:51820',
        address: '10.66.66.10/32',
        dns: '1.1.1.1',
        allowedIps: '0.0.0.0/0, ::/0',
        connected: false,
        createdAt: Date.now(),
        lastUsed: null
      }
    ];
    tunnelSequence += 1;
    pushLog('vpn', 'ok', 'Imported WireGuard tunnel "Tokyo edge" (preview).');
    return { ok: true, changed: true, message: 'Imported "Tokyo edge" (preview).' };
  },

  async createTunnel(input: NewTunnelInput): Promise<TunnelCreated> {
    await wait(700);
    if (!/^[\w][\w .-]{0,39}$/.test(input.name.trim())) {
      return { ok: false, message: 'Use a tunnel name between 1 and 40 characters.' };
    }
    if (!/^[A-Za-z0-9+/]{43}=$/.test(input.serverPublicKey.trim())) {
      return { ok: false, message: 'That server public key is not a valid WireGuard key (44 base64 characters).' };
    }
    if (!/^([a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\]):\d{1,5}$/.test(input.endpoint.trim())) {
      return { ok: false, message: 'Use an endpoint in host:port form, for example vpn.example.com:51820.' };
    }
    const id = `preview-new-${tunnelSequence}`;
    tunnelSequence += 1;
    tunnels = [
      ...tunnels,
      {
        id,
        name: input.name.trim(),
        endpoint: input.endpoint.trim(),
        address: input.address.trim() || '10.66.66.2/32',
        dns: input.dns.trim() || 'System DNS',
        allowedIps: input.allowedIps.trim() || '0.0.0.0/0, ::/0',
        connected: false,
        createdAt: Date.now(),
        lastUsed: null
      }
    ];
    pushLog('vpn', 'ok', `Created WireGuard tunnel "${input.name.trim()}" (preview).`);
    return {
      ok: true,
      changed: true,
      message: 'Tunnel saved (preview). Add this public key to the server peer list.',
      publicKey: 'Zmxvd2VyLXBlcmZvcm1hbmNlLXBhY2stZGVtby1rZXk='
    };
  },

  async removeTunnel(id: string): Promise<ActionResult> {
    const target = tunnels.find((tunnel) => tunnel.id === id);
    if (!target) return { ok: false, message: 'That tunnel no longer exists.' };
    await wait(380);
    tunnels = tunnels.filter((tunnel) => tunnel.id !== id);
    if (activeTunnel === id) activeTunnel = null;
    pushLog('vpn', 'ok', `Removed tunnel "${target.name}" (preview).`);
    return { ok: true, changed: true, message: `Removed "${target.name}" (preview).` };
  },

  async connectTunnel(id: string): Promise<ActionResult> {
    const target = tunnels.find((tunnel) => tunnel.id === id);
    if (!target) return { ok: false, message: 'Select a tunnel first.' };
    await wait(950);
    activeTunnel = id;
    tunnels = tunnels.map((tunnel) => (tunnel.id === id ? { ...tunnel, lastUsed: Date.now() } : tunnel));
    pushLog('vpn', 'ok', `Connected WireGuard tunnel "${target.name}" (preview).`);
    return { ok: true, changed: true, message: `Connected to "${target.name}" (preview).` };
  },

  async disconnectTunnel(): Promise<ActionResult> {
    await wait(600);
    activeTunnel = null;
    pushLog('vpn', 'info', 'Disconnected the preview tunnel.');
    return { ok: true, changed: true, message: 'Disconnected (preview).' };
  },

  async measureLatency(): Promise<number | null> {
    await wait(140);
    latency = Math.round(16 + Math.random() * 11);
    return latency;
  },

  openWireGuardInstall(): void {
    window.open('https://www.wireguard.com/install/', '_blank', 'noopener,noreferrer');
  },

  async getLog(): Promise<LogEntry[]> {
    return [...logs];
  },

  async clearLog(): Promise<void> {
    logs.length = 0;
  },

  async getSettings(): Promise<Settings> {
    return { ...settings };
  },

  async setSettings(patch: Partial<Settings>): Promise<Settings> {
    await wait(160);
    settings = { ...settings, ...patch };
    return { ...settings };
  },

  async relaunchAdmin(): Promise<ActionResult> {
    return { ok: false, message: 'Elevation is only available in the Windows build.' };
  },

  copyText(text: string): void {
    void navigator.clipboard?.writeText(text).catch(() => undefined);
  },

  openExternal(url: string): void {
    window.open(url, '_blank', 'noopener,noreferrer');
  },

  minimize(): void {
    /* preview */
  },

  toggleMaximize(): void {
    /* preview */
  },

  close(): void {
    /* preview */
  },

  onMaximizeChange(): () => void {
    return () => undefined;
  }
};

export function createMockApi(): FlowerApi {
  return mock;
}
