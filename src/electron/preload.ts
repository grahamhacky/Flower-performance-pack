import { contextBridge, ipcRenderer } from 'electron';
import type { FlowerApi } from '../shared/api';

const api: FlowerApi = {
  bootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  getMetrics: () => ipcRenderer.invoke('metrics:get'),
  getTweaks: () => ipcRenderer.invoke('tweaks:list'),
  applyTweak: (id) => ipcRenderer.invoke('tweak:apply', id),
  revertTweak: (id) => ipcRenderer.invoke('tweak:revert', id),
  revertAll: () => ipcRenderer.invoke('tweak:revert-all'),
  applyProfile: (id) => ipcRenderer.invoke('profile:apply', id),
  flushDns: () => ipcRenderer.invoke('system:flush-dns'),

  getProcesses: () => ipcRenderer.invoke('processes:list'),
  setPriority: (pid, level) => ipcRenderer.invoke('processes:priority', pid, level),
  killProcess: (pid) => ipcRenderer.invoke('processes:kill', pid),

  getVpn: () => ipcRenderer.invoke('vpn:get'),
  rescanVpn: () => ipcRenderer.invoke('vpn:rescan'),
  importTunnel: () => ipcRenderer.invoke('vpn:import'),
  createTunnel: (input) => ipcRenderer.invoke('vpn:create', input),
  removeTunnel: (id) => ipcRenderer.invoke('vpn:remove', id),
  connectTunnel: (id) => ipcRenderer.invoke('vpn:connect', id),
  disconnectTunnel: () => ipcRenderer.invoke('vpn:disconnect'),
  measureLatency: () => ipcRenderer.invoke('vpn:measure-latency'),
  openWireGuardInstall: () => ipcRenderer.send('vpn:wireguard-install'),

  getLog: () => ipcRenderer.invoke('log:get'),
  clearLog: () => ipcRenderer.invoke('log:clear'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  relaunchAdmin: () => ipcRenderer.invoke('system:relaunch-admin'),
  openExternal: (url) => ipcRenderer.send('app:open-external', url),
  copyText: (text) => ipcRenderer.send('app:copy-text', text),

  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  close: () => ipcRenderer.send('window:close'),
  onMaximizeChange: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, maximized: boolean) => callback(maximized);
    ipcRenderer.on('window:maximized', listener);
    return () => {
      ipcRenderer.removeListener('window:maximized', listener);
    };
  }
};

contextBridge.exposeInMainWorld('flower', api);
