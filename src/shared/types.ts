export type TweakGroup = 'power' | 'windows' | 'network';

export type TweakId =
  | 'power-plan'
  | 'gpu-scheduling'
  | 'game-mode'
  | 'game-dvr'
  | 'visual-effects'
  | 'mouse-accel'
  | 'power-throttling'
  | 'network-throttling'
  | 'nagle'
  | 'dns';

export type ProfileId = 'balanced' | 'competitive' | 'maximum';
export type PriorityLevel = 'normal' | 'above' | 'high';
export type LogScope = 'tweak' | 'vpn' | 'system' | 'profile';
export type LogLevel = 'ok' | 'info' | 'warn' | 'error';

export interface TweakMeta {
  id: TweakId;
  name: string;
  blurb: string;
  group: TweakGroup;
  requiresRestart?: boolean;
  advanced?: boolean;
}

export interface TweakStatus extends TweakMeta {
  applied: boolean;
  available: boolean;
}

export interface AppInfo {
  version: string;
  platform: string;
  isWindows: boolean;
  isAdmin: boolean;
  demo: boolean;
  cpu: string;
  cores: number;
  memTotal: number;
  os: string;
  build: string;
  gpu: string;
  hostname: string;
  arch: string;
}

export interface Metrics {
  ts: number;
  cpu: number;
  memUsed: number;
  memTotal: number;
  down: number;
  up: number;
  uptime: number;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  changed?: boolean;
  canceled?: boolean;
}

export interface ProcessInfo {
  pid: number;
  name: string;
  cpu: number;
  mem: number;
  user: string;
}

export interface TunnelInfo {
  id: string;
  name: string;
  endpoint: string;
  address: string;
  dns: string;
  allowedIps: string;
  connected: boolean;
  createdAt: number;
  lastUsed: number | null;
}

export interface TunnelRecord {
  id: string;
  name: string;
  configName: string;
  endpoint: string;
  address: string;
  dns: string;
  allowedIps: string;
  createdAt: number;
  lastUsed: number | null;
}

export interface VpnSnapshot {
  installed: boolean;
  path: string | null;
  tunnels: TunnelInfo[];
  active: string | null;
  latency: number | null;
}

export interface NewTunnelInput {
  name: string;
  address: string;
  dns: string;
  serverPublicKey: string;
  endpoint: string;
  allowedIps: string;
  persistentKeepalive: number;
}

export interface TunnelCreated extends ActionResult {
  publicKey?: string;
}

export interface LogEntry {
  id: string;
  ts: number;
  scope: LogScope;
  level: LogLevel;
  message: string;
}

export interface Settings {
  startWithWindows: boolean;
  ambientMotion: boolean;
  sampleInterval: number;
}

export interface BackupSummary {
  tweaks: number;
  pendingRestart: boolean;
}

export type RegistryValueType = 'dword' | 'qword' | 'string';

export type BackupRecord =
  | {
      kind: 'registry';
      path: string;
      name: string;
      existed: boolean;
      value: string | number | null;
      valueType: RegistryValueType;
    }
  | { kind: 'power'; guid: string; fallback?: boolean }
  | { kind: 'dns'; adapters: { alias: string; servers: string[] }[] }
  | { kind: 'demo' };

export interface BootstrapData {
  info: AppInfo;
  tweaks: TweakStatus[];
  vpn: VpnSnapshot;
  log: LogEntry[];
  settings: Settings;
  backups: BackupSummary;
}
