import os from 'node:os';
import { app } from 'electron';
import si from 'systeminformation';
import type { AppInfo, Metrics, PriorityLevel, ProcessInfo, ActionResult } from '../../shared/types';
import { isCriticalProcess } from '../../shared/processes';
import { runFile, runPs } from '../util/exec';

const DEMO = process.platform !== 'win32';

let cachedInfo: AppInfo | null = null;
let cachedAdmin: boolean | null = null;
let lastCpuTimes = os.cpus().map((cpu) => cpu.times);
let defaultInterface: string | null = null;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function isDemoPlatform(): boolean {
  return DEMO;
}

export async function getAdminState(): Promise<boolean> {
  if (DEMO) return false;
  if (cachedAdmin !== null) return cachedAdmin;
  try {
    const output = await runPs(
      `([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)`
    );
    cachedAdmin = /true/i.test(output);
  } catch {
    cachedAdmin = false;
  }
  return cachedAdmin;
}

export async function getAppInfo(): Promise<AppInfo> {
  if (cachedInfo) return cachedInfo;

  const isWindows = process.platform === 'win32';
  const [osResult, gpuResult, admin] = await Promise.all([
    si.osInfo().catch(() => null),
    si.graphics().catch(() => null),
    getAdminState()
  ]);

  const cpuModel = os.cpus()[0]?.model?.replace(/\s+/g, ' ').trim() || 'Unknown processor';
  const gpuModel = gpuResult?.controllers?.[0]?.model?.trim() || 'Graphics adapter unavailable';
  const osLabel = osResult
    ? [osResult.distro, osResult.release].filter(Boolean).join(' ').trim()
    : isWindows
      ? 'Windows'
      : `${os.type()} ${os.release()}`;

  cachedInfo = {
    version: app.getVersion(),
    platform: process.platform,
    isWindows,
    isAdmin: admin,
    demo: DEMO,
    cpu: cpuModel,
    cores: os.cpus().length,
    memTotal: os.totalmem(),
    os: osLabel,
    build: osResult?.build ?? '',
    gpu: gpuModel,
    hostname: os.hostname(),
    arch: process.arch
  };
  return cachedInfo;
}

function readCpuUsage(): number {
  const now = os.cpus().map((cpu) => cpu.times);
  let idleDelta = 0;
  let totalDelta = 0;
  for (let index = 0; index < now.length; index += 1) {
    const previous = lastCpuTimes[index];
    const current = now[index];
    if (!previous || !current) continue;
    idleDelta += current.idle - previous.idle;
    totalDelta +=
      current.user -
      previous.user +
      (current.nice - previous.nice) +
      (current.sys - previous.sys) +
      (current.idle - previous.idle) +
      (current.irq - previous.irq);
  }
  lastCpuTimes = now;
  if (totalDelta <= 0) return 0;
  return clamp(100 * (1 - idleDelta / totalDelta), 0, 100);
}

function demoMetrics(): Metrics {
  const seconds = Date.now() / 1000;
  const total = os.totalmem();
  return {
    ts: Date.now(),
    cpu: clamp(29 + Math.sin(seconds / 2.7) * 8 + Math.sin(seconds / 0.9) * 3 + Math.random() * 4, 3, 96),
    memUsed: clamp(total * 0.58 + Math.sin(seconds / 5) * total * 0.02 + Math.random() * total * 0.004, 0, total),
    memTotal: total,
    down: 340_000 + Math.abs(Math.sin(seconds / 2.3)) * 1_450_000 + Math.random() * 190_000,
    up: 90_000 + Math.abs(Math.cos(seconds / 3.1)) * 320_000 + Math.random() * 60_000,
    uptime: os.uptime()
  };
}

async function readNetworkRates(): Promise<{ down: number; up: number }> {
  if (DEMO) {
    const seconds = Date.now() / 1000;
    return {
      down: 340_000 + Math.abs(Math.sin(seconds / 2.3)) * 1_450_000 + Math.random() * 190_000,
      up: 90_000 + Math.abs(Math.cos(seconds / 3.1)) * 320_000 + Math.random() * 60_000
    };
  }
  try {
    if (!defaultInterface) {
      defaultInterface = (await si.networkInterfaceDefault()) || '';
    }
    const stats = await si.networkStats(defaultInterface || undefined);
    const active = stats.find((entry) => entry.operstate === 'up') ?? stats[0];
    return {
      down: Math.max(0, active?.rx_sec ?? 0),
      up: Math.max(0, active?.tx_sec ?? 0)
    };
  } catch {
    return { down: 0, up: 0 };
  }
}

export async function getMetrics(): Promise<Metrics> {
  if (DEMO) return demoMetrics();
  const network = await readNetworkRates();
  const total = os.totalmem();
  return {
    ts: Date.now(),
    cpu: round(readCpuUsage(), 1),
    memUsed: total - os.freemem(),
    memTotal: total,
    down: round(network.down, 0),
    up: round(network.up, 0),
    uptime: os.uptime()
  };
}

const DEMO_PROCESSES: { pid: number; name: string; cpu: number; mem: number; user: string }[] = [
  { pid: 4820, name: 'Overwatch.exe', cpu: 41.8, mem: 18.4, user: 'graham' },
  { pid: 2216, name: 'chrome.exe', cpu: 9.6, mem: 7.9, user: 'graham' },
  { pid: 8452, name: 'Discord.exe', cpu: 4.2, mem: 3.1, user: 'graham' },
  { pid: 3120, name: 'steam.exe', cpu: 2.8, mem: 1.7, user: 'graham' },
  { pid: 10244, name: 'Spotify.exe', cpu: 1.9, mem: 2.2, user: 'graham' },
  { pid: 994, name: 'csrss.exe', cpu: 0.6, mem: 0.2, user: 'SYSTEM' },
  { pid: 3784, name: 'explorer.exe', cpu: 0.4, mem: 1.1, user: 'graham' },
  { pid: 7760, name: 'Flower Performance Pack.exe', cpu: 0.3, mem: 0.9, user: 'graham' },
  { pid: 6132, name: 'svchost.exe', cpu: 0.2, mem: 0.6, user: 'SYSTEM' },
  { pid: 1832, name: 'OneDrive.exe', cpu: 0.2, mem: 0.8, user: 'graham' }
];

export async function listProcesses(): Promise<ProcessInfo[]> {
  if (DEMO) {
    return DEMO_PROCESSES.map((process) => ({
      ...process,
      cpu: Math.max(0, round(process.cpu + (Math.random() - 0.5) * 2.2, 1)),
      mem: Math.max(0, round(process.mem + (Math.random() - 0.5) * 0.3, 1))
    })).sort((a, b) => b.cpu - a.cpu);
  }

  const data = await si.processes();
  return data.list
    .filter((process) => process.pid > 0 && process.name)
    .sort((a, b) => (b.cpu ?? 0) - (a.cpu ?? 0))
    .slice(0, 80)
    .map((process) => ({
      pid: process.pid,
      name: process.name,
      cpu: round(process.cpu ?? 0, 1),
      mem: round(process.mem ?? 0, 1),
      user: process.user || ''
    }));
}

export async function setProcessPriority(pid: number, level: PriorityLevel): Promise<ActionResult> {
  if (!Number.isInteger(pid) || pid <= 4) {
    return { ok: false, message: 'That process cannot be tuned.' };
  }
  if (pid === process.pid) {
    return { ok: false, message: 'Flower will not change its own priority.' };
  }
  const levelMap: Record<PriorityLevel, string> = {
    normal: 'Normal',
    above: 'AboveNormal',
    high: 'High'
  };
  if (!levelMap[level]) return { ok: false, message: 'Unknown priority level.' };
  if (DEMO) {
    return { ok: true, message: `Priority set to ${levelMap[level]} (preview).`, changed: true };
  }
  try {
    await runPs(
      `$target = Get-Process -Id ${pid} -ErrorAction Stop; $target.PriorityClass = '${levelMap[level]}'; $target.PriorityClass.ToString()`
    );
    return { ok: true, message: `Priority set to ${levelMap[level]}.`, changed: true };
  } catch (error) {
    return {
      ok: false,
      message: `Could not change priority: ${(error as Error).message}`
    };
  }
}

export async function endProcess(pid: number): Promise<ActionResult> {
  if (!Number.isInteger(pid) || pid <= 4) {
    return { ok: false, message: 'That process cannot be closed.' };
  }
  if (pid === process.pid) {
    return { ok: false, message: 'Flower cannot close itself.' };
  }
  try {
    const data = await si.processes();
    const target = data.list.find((process) => process.pid === pid);
    if (!target) return { ok: false, message: 'That process is no longer running.' };
    if (isCriticalProcess(target.name)) {
      return { ok: false, message: `${target.name} is a protected system process.` };
    }
    if (DEMO) {
      return { ok: true, message: `${target.name} closed (preview).`, changed: true };
    }
    await runFile('taskkill.exe', ['/PID', String(pid), '/F']);
    return { ok: true, message: `${target.name} closed.`, changed: true };
  } catch (error) {
    return { ok: false, message: `Could not close the process: ${(error as Error).message}` };
  }
}

export async function relaunchElevated(): Promise<ActionResult> {
  if (DEMO) {
    return { ok: false, message: 'Elevation is only available on Windows.' };
  }
  if (await getAdminState()) {
    return { ok: false, message: 'Flower is already running as administrator.' };
  }
  if (!app.isPackaged) {
    return { ok: false, message: 'Start the packaged build as administrator to tune Windows.' };
  }
  const exe = process.execPath.replace(/'/g, "''");
  try {
    await runFile('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Start-Process -FilePath '${exe}' -Verb RunAs`
    ]);
    setTimeout(() => app.quit(), 250);
    return { ok: true, message: 'Restarting Flower with administrator rights…' };
  } catch (error) {
    return { ok: false, message: `Could not elevate: ${(error as Error).message}` };
  }
}
