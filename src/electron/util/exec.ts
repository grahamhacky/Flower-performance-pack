import { execFile } from 'node:child_process';

export function runFile(
  file: string,
  args: string[],
  timeout = 20_000
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { windowsHide: true, timeout, maxBuffer: 8 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          const detail = String(stderr || stdout || error.message).trim();
          const wrapped = new Error(detail || error.message);
          (wrapped as Error & { code?: string | number | null }).code = error.code;
          reject(wrapped);
          return;
        }
        resolve({ stdout: String(stdout), stderr: String(stderr) });
      }
    );
  });
}

export function runPs(script: string, timeout = 25_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      'powershell.exe',
      [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        '-'
      ],
      { windowsHide: true, timeout, maxBuffer: 8 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(String(stderr || stdout || error.message).trim() || error.message));
          return;
        }
        resolve(String(stdout).trim());
      }
    );
    child.stdin?.on('error', () => {
      /* the process may exit before the script is written */
    });
    child.stdin?.end(`$ErrorActionPreference = 'Stop'\n${script}\n`, 'utf8');
  });
}

export function psLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export function parseJson<T>(raw: string): T {
  const clean = raw.replace(/^\uFEFF/, '').trim();
  if (!clean) throw new Error('Expected JSON output but the command returned nothing.');
  try {
    return JSON.parse(clean) as T;
  } catch {
    const start = clean.search(/[[{]/);
    const end = Math.max(clean.lastIndexOf('}'), clean.lastIndexOf(']'));
    if (start >= 0 && end > start) {
      return JSON.parse(clean.slice(start, end + 1)) as T;
    }
    throw new Error(`Could not parse command output: ${clean.slice(0, 160)}`);
  }
}

export function asArray<T>(value: T | T[] | null | undefined): T[] {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}
