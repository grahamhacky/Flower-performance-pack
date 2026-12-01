import { app, BrowserWindow, clipboard, ipcMain, Menu, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { applyLaunchSetting, readSettings, updateSettings } from './services/settings';
import {
  clearLog,
  getBackupSummary,
  getLog,
  initStore
} from './services/store';
import {
  endProcess,
  getAppInfo,
  getMetrics,
  listProcesses,
  relaunchElevated,
  setProcessPriority
} from './services/system';
import {
  applyProfile,
  applyTweak,
  flushDns,
  listTweaks,
  revertAll,
  revertTweak
} from './services/tweaks';
import {
  connectTunnel,
  createTunnel,
  disconnectTunnel,
  getVpnSnapshot,
  importTunnel,
  measureLatency,
  openWireGuardInstall,
  removeTunnel,
  rescanVpn
} from './services/vpn';
import type {
  NewTunnelInput,
  PriorityLevel,
  ProfileId,
  Settings,
  TweakId
} from '../shared/types';
import { TWEAK_IDS } from '../shared/tweaks';

// Keep the release and development state separate, and make the documented
// %APPDATA%\flower-performance-pack path stable across product-name changes.
app.setPath(
  'userData',
  path.join(app.getPath('appData'), app.isPackaged ? 'flower-performance-pack' : 'flower-performance-pack-dev')
);

const EXTERNAL_URLS = new Set([
  'https://voracheez.xyz',
  'https://github.com/grahamhacky/Flower-performance-pack',
  'https://github.com/grahamhacky/Flower-performance-pack/releases',
  'https://www.wireguard.com/install/'
]);

let mainWindow: BrowserWindow | null = null;
let ipcRegistered = false;

function isTweakId(value: unknown): value is TweakId {
  return typeof value === 'string' && (TWEAK_IDS as string[]).includes(value);
}

function isProfileId(value: unknown): value is ProfileId {
  return value === 'balanced' || value === 'competitive' || value === 'maximum';
}

function isPriority(value: unknown): value is PriorityLevel {
  return value === 'normal' || value === 'above' || value === 'high';
}

function assertTunnelId(value: unknown): string {
  if (typeof value !== 'string' || value.length < 4 || value.length > 64) {
    throw new Error('Unknown tunnel.');
  }
  return value;
}

function sanitizeTunnelInput(value: unknown): NewTunnelInput {
  if (!value || typeof value !== 'object') throw new Error('Invalid tunnel details.');
  const input = value as Record<string, unknown>;
  const text = (key: string, max: number): string => {
    const candidate = input[key];
    if (typeof candidate !== 'string' || candidate.length > max) {
      throw new Error('Invalid tunnel details.');
    }
    return candidate;
  };
  const keepalive = input.persistentKeepalive;
  return {
    name: text('name', 80),
    address: text('address', 80),
    dns: text('dns', 80),
    serverPublicKey: text('serverPublicKey', 64),
    endpoint: text('endpoint', 200),
    allowedIps: text('allowedIps', 160),
    persistentKeepalive: typeof keepalive === 'number' ? keepalive : 0
  };
}

function assertSettingsPatch(value: unknown): Partial<Settings> {
  if (!value || typeof value !== 'object') throw new Error('Invalid settings.');
  const patch = value as Record<string, unknown>;
  const result: Partial<Settings> = {};
  if (typeof patch.startWithWindows === 'boolean') result.startWithWindows = patch.startWithWindows;
  if (typeof patch.ambientMotion === 'boolean') result.ambientMotion = patch.ambientMotion;
  if (typeof patch.sampleInterval === 'number') result.sampleInterval = patch.sampleInterval;
  return result;
}

function broadcastMaximized(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('window:maximized', mainWindow.isMaximized());
}

function registerIpc(): void {
  if (ipcRegistered) return;
  ipcRegistered = true;

  ipcMain.handle('app:bootstrap', async () => {
    const [info, tweaks, vpn] = await Promise.all([getAppInfo(), listTweaks(), getVpnSnapshot()]);
    return {
      info,
      tweaks,
      vpn,
      log: getLog(),
      settings: readSettings(),
      backups: getBackupSummary()
    };
  });

  ipcMain.handle('metrics:get', () => getMetrics());
  ipcMain.handle('tweaks:list', () => listTweaks());

  ipcMain.handle('tweak:apply', (_event, id: unknown) => {
    if (!isTweakId(id)) throw new Error('Unknown tweak.');
    return applyTweak(id);
  });

  ipcMain.handle('tweak:revert', (_event, id: unknown) => {
    if (!isTweakId(id)) throw new Error('Unknown tweak.');
    return revertTweak(id);
  });

  ipcMain.handle('tweak:revert-all', () => revertAll());

  ipcMain.handle('profile:apply', (_event, id: unknown) => {
    if (!isProfileId(id)) throw new Error('Unknown profile.');
    return applyProfile(id);
  });

  ipcMain.handle('system:flush-dns', () => flushDns());
  ipcMain.handle('system:relaunch-admin', () => relaunchElevated());

  ipcMain.handle('processes:list', () => listProcesses());
  ipcMain.handle('processes:priority', (_event, pid: unknown, level: unknown) => {
    if (typeof pid !== 'number' || !Number.isInteger(pid)) throw new Error('Invalid process.');
    if (!isPriority(level)) throw new Error('Invalid priority.');
    return setProcessPriority(pid, level);
  });
  ipcMain.handle('processes:kill', (_event, pid: unknown) => {
    if (typeof pid !== 'number' || !Number.isInteger(pid)) throw new Error('Invalid process.');
    return endProcess(pid);
  });

  ipcMain.handle('vpn:get', () => getVpnSnapshot());
  ipcMain.handle('vpn:rescan', () => rescanVpn());
  ipcMain.handle('vpn:import', () => importTunnel());
  ipcMain.handle('vpn:create', (_event, input: unknown) => createTunnel(sanitizeTunnelInput(input)));
  ipcMain.handle('vpn:remove', (_event, id: unknown) => removeTunnel(assertTunnelId(id)));
  ipcMain.handle('vpn:connect', (_event, id: unknown) => connectTunnel(assertTunnelId(id)));
  ipcMain.handle('vpn:disconnect', () => disconnectTunnel());
  ipcMain.handle('vpn:measure-latency', () => measureLatency());
  ipcMain.on('vpn:wireguard-install', () => openWireGuardInstall());

  ipcMain.handle('log:get', () => getLog());
  ipcMain.handle('log:clear', () => {
    clearLog();
  });

  ipcMain.handle('settings:get', () => readSettings());
  ipcMain.handle('settings:set', (_event, patch: unknown) =>
    updateSettings(assertSettingsPatch(patch))
  );

  ipcMain.on('app:open-external', (_event, url: unknown) => {
    if (typeof url === 'string' && EXTERNAL_URLS.has(url)) {
      void shell.openExternal(url);
    }
  });

  ipcMain.on('app:copy-text', (_event, text: unknown) => {
    if (typeof text === 'string' && text.length > 0 && text.length <= 4096) {
      clipboard.writeText(text);
    }
  });

  ipcMain.on('window:minimize', () => mainWindow?.minimize());
  ipcMain.on('window:toggle-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('window:close', () => mainWindow?.close());
}

function createWindow(): void {
  const distFile = path.join(__dirname, '../../dist/index.html');
  const distUrl = pathToFileURL(distFile).href;
  const devUrl = !app.isPackaged ? process.env.VITE_DEV_SERVER_URL : undefined;
  let devOrigin: string | null = null;
  if (devUrl) {
    try {
      devOrigin = new URL(devUrl).origin;
    } catch {
      devOrigin = null;
    }
  }

  const iconPath = path.join(__dirname, '../../build/icon.png');
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    frame: false,
    backgroundColor: '#070a12',
    title: 'Flower Performance Pack',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    broadcastMaximized();
  });

  mainWindow.on('maximize', broadcastMaximized);
  mainWindow.on('unmaximize', broadcastMaximized);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (EXTERNAL_URLS.has(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    let allowed = false;
    try {
      const parsed = new URL(url);
      allowed = devOrigin
        ? parsed.origin === devOrigin
        : url === distUrl || url.startsWith(`${distUrl}#`);
    } catch {
      allowed = false;
    }
    if (!allowed) {
      event.preventDefault();
      if (EXTERNAL_URLS.has(url)) void shell.openExternal(url);
    }
  });

  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  if (devUrl && devOrigin) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(distFile);
  }
}

const hasLock = app.requestSingleInstanceLock();
if (!hasLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('xyz.voracheez.flower.performance');
    Menu.setApplicationMenu(null);
    initStore();
    applyLaunchSetting();
    registerIpc();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
