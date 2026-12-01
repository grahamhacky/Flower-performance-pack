import { dialog, shell } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import si from 'systeminformation';
import type {
  ActionResult,
  NewTunnelInput,
  TunnelCreated,
  TunnelInfo,
  TunnelRecord,
  VpnSnapshot
} from '../../shared/types';
import { addLog, getDataDir, getState, saveState } from './store';
import { isDemoPlatform } from './system';
import { runFile } from '../util/exec';

const DEMO = isDemoPlatform();
const WIREGUARD_URL = 'https://www.wireguard.com/install/';
const KEY_PATTERN = /^[A-Za-z0-9+/]{43}=$/;

let wireguardPath: string | null | undefined;
let demoActive: string | null = null;
let latencyCache: { value: number | null; at: number } | null = null;

function cleanError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const first = message
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)[0];
  return first ? first.slice(0, 220) : 'Unknown WireGuard error.';
}

function tunnelsDir(): string {
  const dir = path.join(getDataDir(), 'tunnels');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function findWireGuard(force = false): Promise<string | null> {
  if (!force && wireguardPath !== undefined) return wireguardPath;
  if (DEMO) return (wireguardPath = null);

  const candidates = [
    path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'WireGuard', 'wireguard.exe'),
    path.join(
      process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)',
      'WireGuard',
      'wireguard.exe'
    ),
    path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'WireGuard', 'wireguard.exe')
  ];

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      wireguardPath = candidate;
      return candidate;
    }
  }

  try {
    const { stdout } = await runFile('where.exe', ['wireguard.exe']);
    const found = stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && fs.existsSync(line));
    if (found) {
      wireguardPath = found;
      return found;
    }
  } catch {
    /* not on PATH */
  }

  wireguardPath = null;
  return null;
}

async function serviceRunning(configName: string): Promise<boolean> {
  if (DEMO) return demoActive === configName;
  try {
    const { stdout } = await runFile('sc.exe', ['query', `WireGuardTunnel$${configName}`]);
    // The numeric state is language-independent; the label after it is localized.
    return /STATE\s*:\s*4\b/i.test(stdout);
  } catch {
    return false;
  }
}

async function serviceExists(configName: string): Promise<boolean> {
  if (DEMO) return demoActive === configName;
  try {
    await runFile('sc.exe', ['query', `WireGuardTunnel$${configName}`]);
    return true;
  } catch {
    return false;
  }
}

function toInfo(record: TunnelRecord, connected: boolean): TunnelInfo {
  return {
    id: record.id,
    name: record.name,
    endpoint: record.endpoint,
    address: record.address,
    dns: record.dns,
    allowedIps: record.allowedIps,
    connected,
    createdAt: record.createdAt,
    lastUsed: record.lastUsed
  };
}

function demoSnapshot(): VpnSnapshot {
  const records = getState().tunnels;
  const tunnels = records.map((record) => toInfo(record, demoActive === record.id));
  return {
    installed: true,
    path: 'preview',
    tunnels,
    active: tunnels.find((tunnel) => tunnel.connected)?.id ?? null,
    latency: null
  };
}

export async function getVpnSnapshot(): Promise<VpnSnapshot> {
  if (DEMO) return demoSnapshot();

  const executable = await findWireGuard();
  const records = getState().tunnels;
  const tunnels: TunnelInfo[] = [];
  for (const record of records) {
    tunnels.push(toInfo(record, await serviceRunning(record.configName)));
  }

  return {
    installed: Boolean(executable),
    path: executable,
    tunnels,
    active: tunnels.find((tunnel) => tunnel.connected)?.id ?? null,
    latency: null
  };
}

export async function rescanVpn(): Promise<VpnSnapshot> {
  await findWireGuard(true);
  return getVpnSnapshot();
}

export async function measureLatency(): Promise<number | null> {
  if (DEMO) return Math.round(14 + Math.random() * 12);
  if (latencyCache && Date.now() - latencyCache.at < 1200) return latencyCache.value;
  try {
    const value = await si.inetLatency('1.1.1.1');
    const result = Number.isFinite(value) && value > 0 ? Math.round(value) : null;
    latencyCache = { value: result, at: Date.now() };
    return result;
  } catch {
    latencyCache = { value: null, at: Date.now() };
    return null;
  }
}

function readField(config: string, key: string): string {
  const match = config.match(new RegExp(`^\\s*${key}\\s*=\\s*(.+)$`, 'mi'));
  return match ? match[1].trim() : '';
}

function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return slug || 'tunnel';
}

function uniqueConfigName(name: string): string {
  const base = slugify(name);
  let candidate = base;
  let index = 2;
  while (
    fs.existsSync(path.join(tunnelsDir(), `${candidate}.conf`)) ||
    getState().tunnels.some((tunnel) => tunnel.configName === candidate)
  ) {
    candidate = `${base}-${index}`;
    index += 1;
  }
  return candidate;
}

function escapeConfig(value: string): string {
  return value.replace(/[\r\n]/g, ' ').trim();
}

export async function importTunnel(): Promise<ActionResult> {
  if (DEMO) {
    return { ok: false, message: 'Importing a real tunnel is available on Windows.' };
  }

  let filePath: string;
  try {
    const result = await dialog.showOpenDialog({
      title: 'Import WireGuard configuration',
      buttonLabel: 'Import tunnel',
      properties: ['openFile'],
      filters: [{ name: 'WireGuard configuration', extensions: ['conf'] }]
    });
    if (result.canceled || !result.filePaths[0]) {
      return { ok: false, canceled: true, message: 'Import cancelled.' };
    }
    filePath = result.filePaths[0];
  } catch (error) {
    return { ok: false, message: `Could not open the file picker: ${cleanError(error)}` };
  }

  try {
    const config = fs.readFileSync(filePath, 'utf8');
    if (!/^\s*\[Interface\]/im.test(config) || !/^\s*PrivateKey\s*=/im.test(config)) {
      return { ok: false, message: 'That file is not a WireGuard configuration (no [Interface] or PrivateKey).' };
    }
    if (!/^\s*\[Peer\]/im.test(config)) {
      return { ok: false, message: 'That WireGuard configuration has no [Peer] section.' };
    }

    const baseName = path.basename(filePath, path.extname(filePath));
    const displayName =
      baseName.replace(/[^\w .-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Imported tunnel';
    const configName = uniqueConfigName(displayName);
    const destination = path.join(tunnelsDir(), `${configName}.conf`);
    fs.copyFileSync(filePath, destination);
    try {
      fs.chmodSync(destination, 0o600);
    } catch {
      /* Windows ACLs inherit from the user profile */
    }

    const record: TunnelRecord = {
      id: crypto.randomUUID(),
      name: displayName,
      configName,
      endpoint: readField(config, 'Endpoint') || '—',
      address: readField(config, 'Address') || '—',
      dns: readField(config, 'DNS') || '—',
      allowedIps: readField(config, 'AllowedIPs') || '—',
      createdAt: Date.now(),
      lastUsed: null
    };
    getState().tunnels.push(record);
    saveState();
    addLog('vpn', 'ok', `Imported WireGuard tunnel "${record.name}".`);
    return { ok: true, changed: true, message: `Imported "${record.name}".` };
  } catch (error) {
    return { ok: false, message: `Could not import the tunnel: ${cleanError(error)}` };
  }
}

function validateCreate(input: NewTunnelInput): string | null {
  if (!input || typeof input !== 'object') return 'The tunnel details are missing.';
  if (!/^[\w][\w .-]{0,39}$/.test(input.name.trim())) {
    return 'Use a tunnel name between 1 and 40 characters.';
  }
  if (!KEY_PATTERN.test(input.serverPublicKey.trim())) {
    return 'That server public key is not a valid WireGuard key (44 base64 characters).';
  }
  if (!/^([a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\]):\d{1,5}$/.test(input.endpoint.trim())) {
    return 'Use an endpoint in host:port form, for example vpn.example.com:51820.';
  }
  if (!/^[0-9a-fA-F:./, ]{3,80}$/.test(input.address.trim())) {
    return 'That interface address is not valid.';
  }
  if (input.dns.trim() && !/^[0-9a-fA-F:., ]{3,80}$/.test(input.dns.trim())) {
    return 'That DNS value is not valid.';
  }
  if (!/^[0-9a-fA-F:./, ]{3,120}$/.test(input.allowedIps.trim())) {
    return 'That AllowedIPs value is not valid.';
  }
  if (
    !Number.isInteger(input.persistentKeepalive) ||
    input.persistentKeepalive < 0 ||
    input.persistentKeepalive > 120
  ) {
    return 'Persistent keepalive must be between 0 and 120 seconds.';
  }
  for (const value of [
    input.name,
    input.serverPublicKey,
    input.endpoint,
    input.address,
    input.dns,
    input.allowedIps
  ]) {
    if (/[\r\n]/.test(value)) return 'Fields cannot contain line breaks.';
  }
  return null;
}

function generateKeypair(): { privateKey: string; publicKey: string } {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('x25519');
  const privateRaw = privateKey.export({ type: 'pkcs8', format: 'der' }).subarray(-32);
  const publicRaw = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);
  return {
    privateKey: privateRaw.toString('base64'),
    publicKey: publicRaw.toString('base64')
  };
}

export async function createTunnel(input: NewTunnelInput): Promise<TunnelCreated> {
  if (DEMO) {
    return { ok: false, message: 'Creating a real tunnel is available on Windows.' };
  }
  const problem = validateCreate(input);
  if (problem) return { ok: false, message: problem };

  try {
    const keys = generateKeypair();
    const configName = uniqueConfigName(input.name);
    const keepalive = input.persistentKeepalive > 0 ? `\nPersistentKeepalive = ${input.persistentKeepalive}` : '';
    const dns = input.dns.trim() ? `\nDNS = ${escapeConfig(input.dns)}` : '';
    const config = `[Interface]
PrivateKey = ${keys.privateKey}
Address = ${escapeConfig(input.address)}${dns}

[Peer]
PublicKey = ${escapeConfig(input.serverPublicKey)}
AllowedIPs = ${escapeConfig(input.allowedIps)}
Endpoint = ${escapeConfig(input.endpoint)}${keepalive}
`;
    const file = path.join(tunnelsDir(), `${configName}.conf`);
    fs.writeFileSync(file, config, { encoding: 'utf8', mode: 0o600 });

    const record: TunnelRecord = {
      id: crypto.randomUUID(),
      name: input.name.trim(),
      configName,
      endpoint: input.endpoint.trim(),
      address: input.address.trim(),
      dns: dns ? input.dns.trim() : 'System DNS',
      allowedIps: input.allowedIps.trim(),
      createdAt: Date.now(),
      lastUsed: null
    };
    getState().tunnels.push(record);
    saveState();
    addLog('vpn', 'ok', `Created WireGuard tunnel "${record.name}".`);
    return {
      ok: true,
      changed: true,
      message: `Tunnel saved. Add this public key to the server's peer list, then connect.`,
      publicKey: keys.publicKey
    };
  } catch (error) {
    return { ok: false, message: `Could not create the tunnel: ${cleanError(error)}` };
  }
}

export async function removeTunnel(id: string): Promise<ActionResult> {
  const state = getState();
  const record = state.tunnels.find((tunnel) => tunnel.id === id);
  if (!record) return { ok: false, message: 'That tunnel no longer exists.' };

  if (DEMO) {
    if (demoActive === id) demoActive = null;
    state.tunnels = state.tunnels.filter((tunnel) => tunnel.id !== id);
    saveState();
    addLog('vpn', 'ok', `Removed tunnel "${record.name}" (preview).`);
    return { ok: true, changed: true, message: `Removed "${record.name}".` };
  }

  if (await serviceExists(record.configName)) {
    const disconnected = await disconnectTunnel();
    if (!disconnected.ok) return disconnected;
  }

  try {
    const file = path.join(tunnelsDir(), `${record.configName}.conf`);
    if (path.resolve(file).startsWith(path.resolve(tunnelsDir())) && fs.existsSync(file)) {
      fs.rmSync(file, { force: true });
    }
    state.tunnels = state.tunnels.filter((tunnel) => tunnel.id !== id);
    saveState();
    addLog('vpn', 'ok', `Removed tunnel "${record.name}".`);
    return { ok: true, changed: true, message: `Removed "${record.name}".` };
  } catch (error) {
    return { ok: false, message: `Could not remove the tunnel: ${cleanError(error)}` };
  }
}

export async function connectTunnel(id: string): Promise<ActionResult> {
  const state = getState();
  const record = state.tunnels.find((tunnel) => tunnel.id === id);
  if (!record) return { ok: false, message: 'Select a tunnel first.' };

  if (DEMO) {
    demoActive = id;
    record.lastUsed = Date.now();
    saveState();
    addLog('vpn', 'ok', `Connected to "${record.name}" (preview).`);
    return { ok: true, changed: true, message: `Connected to "${record.name}" (preview).` };
  }

  const executable = await findWireGuard();
  if (!executable) {
    return {
      ok: false,
      message: 'WireGuard for Windows is not installed. Install it, then rescan.'
    };
  }

  const configPath = path.join(tunnelsDir(), `${record.configName}.conf`);
  if (!fs.existsSync(configPath)) {
    return { ok: false, message: 'The tunnel configuration file is missing. Re-import it.' };
  }

  if (await serviceRunning(record.configName)) {
    return { ok: true, changed: false, message: `${record.name} is already connected.` };
  }

  if (await serviceExists(record.configName)) {
    try {
      await runFile(executable, ['/uninstalltunnelservice', record.configName], 20_000);
    } catch (error) {
      return {
        ok: false,
        message: `Could not clear the stopped tunnel service: ${cleanError(error)}`
      };
    }
  }

  for (const other of state.tunnels) {
    if (other.id !== record.id && (await serviceRunning(other.configName))) {
      const disconnected = await disconnectTunnel();
      if (!disconnected.ok) return disconnected;
    }
  }

  try {
    await runFile(executable, ['/installtunnelservice', configPath], 30_000);
    let running = false;
    for (let attempt = 0; attempt < 24; attempt += 1) {
      if (await serviceRunning(record.configName)) {
        running = true;
        break;
      }
      await delay(250);
    }
    if (!running) {
      try {
        await runFile(executable, ['/uninstalltunnelservice', record.configName], 20_000);
      } catch {
        /* best-effort cleanup of a service that never reached RUNNING */
      }
      addLog('vpn', 'error', `Tunnel "${record.name}" did not reach a running state.`);
      return {
        ok: false,
        message: 'WireGuard did not start the tunnel. Check the endpoint, keys and server status.'
      };
    }
    record.lastUsed = Date.now();
    saveState();
    addLog('vpn', 'ok', `Connected WireGuard tunnel "${record.name}".`);
    return { ok: true, changed: true, message: `Connected to "${record.name}".` };
  } catch (error) {
    addLog('vpn', 'error', `Tunnel "${record.name}" failed: ${cleanError(error)}`);
    return { ok: false, message: `Could not connect: ${cleanError(error)}` };
  }
}

export async function disconnectTunnel(): Promise<ActionResult> {
  if (DEMO) {
    demoActive = null;
    addLog('vpn', 'info', 'Disconnected the preview tunnel.');
    return { ok: true, changed: true, message: 'Disconnected (preview).' };
  }

  const executable = await findWireGuard();
  if (!executable) {
    return { ok: false, message: 'WireGuard for Windows is not installed.' };
  }

  const state = getState();
  const installed: TunnelRecord[] = [];
  for (const record of state.tunnels) {
    if (await serviceExists(record.configName)) installed.push(record);
  }
  if (!installed.length) {
    return { ok: true, changed: false, message: 'No tunnel is connected.' };
  }

  const failures: string[] = [];
  for (const record of installed) {
    try {
      await runFile(executable, ['/uninstalltunnelservice', record.configName], 20_000);
      addLog('vpn', 'info', `Disconnected WireGuard tunnel "${record.name}".`);
    } catch (error) {
      failures.push(`${record.name}: ${cleanError(error)}`);
    }
  }

  return failures.length
    ? { ok: false, message: `Could not disconnect: ${failures.join(' · ')}` }
    : { ok: true, changed: true, message: 'Tunnel disconnected.' };
}

export function openWireGuardInstall(): void {
  void shell.openExternal(WIREGUARD_URL);
}
