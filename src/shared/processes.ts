const CRITICAL = new Set(
  [
    'system',
    'registry',
    'memory compression',
    'secure system',
    'csrss',
    'wininit',
    'winlogon',
    'services',
    'lsass',
    'smss',
    'svchost',
    'fontdrvhost',
    'dwm',
    'sihost',
    'ctfmon',
    'explorer',
    'audiodg',
    'conhost',
    'spoolsv'
  ].map((name) => name.toLowerCase())
);

export function isCriticalProcess(name: string): boolean {
  return CRITICAL.has(name.replace(/\.exe$/i, '').trim().toLowerCase());
}
