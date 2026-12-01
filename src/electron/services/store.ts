import { app } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type {
  BackupRecord,
  LogEntry,
  LogLevel,
  LogScope,
  Settings,
  TunnelRecord,
  TweakId
} from '../../shared/types';

interface PersistedState {
  backups: Partial<Record<TweakId, BackupRecord[]>>;
  pendingRestart: boolean;
  pendingRestartAt: number | null;
  log: LogEntry[];
  settings: Settings;
  tunnels: TunnelRecord[];
}

const DEFAULT_SETTINGS: Settings = {
  startWithWindows: false,
  ambientMotion: true,
  sampleInterval: 1000
};

const DEFAULT_STATE: PersistedState = {
  backups: {},
  pendingRestart: false,
  pendingRestartAt: null,
  log: [],
  settings: DEFAULT_SETTINGS,
  tunnels: []
};

let state: PersistedState = structuredClone(DEFAULT_STATE);
let stateFile = '';
let initialized = false;

export function initStore(): void {
  if (initialized) return;
  const dir = app.getPath('userData');
  fs.mkdirSync(dir, { recursive: true });
  stateFile = path.join(dir, 'state.json');
  try {
    const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Partial<PersistedState>;
    const bootTime = Date.now() - os.uptime() * 1000;
    const pendingRestartAt =
      typeof parsed.pendingRestartAt === 'number'
        ? parsed.pendingRestartAt
        : parsed.pendingRestart
          ? Date.now()
          : null;
    // If Windows booted after the tweak was applied, the pending restart is done.
    const stillPending =
      Boolean(parsed.pendingRestart) && pendingRestartAt !== null && bootTime < pendingRestartAt;
    state = {
      backups: parsed.backups && typeof parsed.backups === 'object' ? parsed.backups : {},
      pendingRestart: stillPending,
      pendingRestartAt: stillPending ? pendingRestartAt : null,
      log: Array.isArray(parsed.log) ? parsed.log.slice(-300) : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      tunnels: Array.isArray(parsed.tunnels) ? parsed.tunnels : []
    };
  } catch {
    state = structuredClone(DEFAULT_STATE);
    persist();
  }
  initialized = true;
}

function persist(): void {
  if (!stateFile) return;
  const temp = `${stateFile}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(state, null, 2), 'utf8');
  try {
    fs.renameSync(temp, stateFile);
  } catch {
    fs.writeFileSync(stateFile, JSON.stringify(state, null, 2), 'utf8');
    fs.rmSync(temp, { force: true });
  }
}

export function getState(): PersistedState {
  return state;
}

export function saveState(): void {
  persist();
}

export function getDataDir(): string {
  return app.getPath('userData');
}

export function addLog(scope: LogScope, level: LogLevel, message: string): LogEntry {
  const entry: LogEntry = {
    id: randomUUID(),
    ts: Date.now(),
    scope,
    level,
    message
  };
  state.log.push(entry);
  if (state.log.length > 300) state.log = state.log.slice(-300);
  persist();
  return entry;
}

export function getLog(): LogEntry[] {
  return [...state.log];
}

export function clearLog(): void {
  state.log = [];
  persist();
}

export function getSettings(): Settings {
  return { ...DEFAULT_SETTINGS, ...state.settings };
}

export function saveSettings(settings: Settings): void {
  state.settings = settings;
  persist();
}

export function getBackupSummary(): { tweaks: number; pendingRestart: boolean } {
  return {
    tweaks: Object.values(state.backups).filter((records) => records && records.length > 0).length,
    pendingRestart: state.pendingRestart
  };
}
