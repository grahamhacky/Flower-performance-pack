import { app } from 'electron';
import { getSettings, saveSettings } from './store';
import type { Settings } from '../../shared/types';

const SAMPLE_INTERVALS = new Set([1000, 2000, 5000]);

export function readSettings(): Settings {
  return getSettings();
}

export function updateSettings(patch: Partial<Settings>): Settings {
  const current = getSettings();
  const next: Settings = {
    startWithWindows:
      typeof patch.startWithWindows === 'boolean' ? patch.startWithWindows : current.startWithWindows,
    ambientMotion:
      typeof patch.ambientMotion === 'boolean' ? patch.ambientMotion : current.ambientMotion,
    sampleInterval:
      typeof patch.sampleInterval === 'number' && SAMPLE_INTERVALS.has(patch.sampleInterval)
        ? patch.sampleInterval
        : current.sampleInterval
  };
  saveSettings(next);
  applyLaunchSetting();
  return next;
}

export function applyLaunchSetting(): void {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  try {
    app.setLoginItemSettings({ openAtLogin: getSettings().startWithWindows });
  } catch {
    /* the setting is non-critical */
  }
}
