import type {
  ActionResult,
  BootstrapData,
  LogEntry,
  Metrics,
  NewTunnelInput,
  PriorityLevel,
  ProcessInfo,
  ProfileId,
  Settings,
  TunnelCreated,
  TweakId,
  TweakStatus,
  VpnSnapshot
} from './types';

export interface FlowerApi {
  bootstrap(): Promise<BootstrapData>;
  getMetrics(): Promise<Metrics>;
  getTweaks(): Promise<TweakStatus[]>;
  applyTweak(id: TweakId): Promise<ActionResult>;
  revertTweak(id: TweakId): Promise<ActionResult>;
  revertAll(): Promise<ActionResult>;
  applyProfile(id: ProfileId): Promise<ActionResult>;
  flushDns(): Promise<ActionResult>;

  getProcesses(): Promise<ProcessInfo[]>;
  setPriority(pid: number, level: PriorityLevel): Promise<ActionResult>;
  killProcess(pid: number): Promise<ActionResult>;

  getVpn(): Promise<VpnSnapshot>;
  rescanVpn(): Promise<VpnSnapshot>;
  importTunnel(): Promise<ActionResult>;
  createTunnel(input: NewTunnelInput): Promise<TunnelCreated>;
  removeTunnel(id: string): Promise<ActionResult>;
  connectTunnel(id: string): Promise<ActionResult>;
  disconnectTunnel(): Promise<ActionResult>;
  measureLatency(): Promise<number | null>;
  openWireGuardInstall(): void;

  getLog(): Promise<LogEntry[]>;
  clearLog(): Promise<void>;
  getSettings(): Promise<Settings>;
  setSettings(patch: Partial<Settings>): Promise<Settings>;
  relaunchAdmin(): Promise<ActionResult>;
  openExternal(url: string): void;
  copyText(text: string): void;

  minimize(): void;
  toggleMaximize(): void;
  close(): void;
  onMaximizeChange(callback: (maximized: boolean) => void): () => void;
}

declare global {
  interface Window {
    flower?: FlowerApi;
  }
}
