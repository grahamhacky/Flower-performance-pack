import type {
  ActionResult,
  BackupRecord,
  ProfileId,
  RegistryValueType,
  TweakId,
  TweakStatus
} from '../../shared/types';
import { profileById, tweakById, TWEAKS, TWEAK_IDS } from '../../shared/tweaks';
import { asArray, parseJson, psLiteral, runPs } from '../util/exec';
import { getState, saveState, addLog } from './store';
import { getAdminState, isDemoPlatform } from './system';

const DEMO = isDemoPlatform();

interface RegistryTarget {
  path: string;
  name: string;
  value: number | string;
  valueType: RegistryValueType;
}

interface RegistrySnapshot {
  path: string;
  name: string;
  exists: boolean;
  value: number | string | null;
  valueType: RegistryValueType;
}

const ULTIMATE_PLAN = 'e9a42b02-d5df-448d-aa00-03f14749eb61';
const HIGH_PERFORMANCE_PLAN = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';

function cleanError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const lines = message
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !line.startsWith('At line:') && !line.startsWith('+'));
  return (lines[0] ?? message).slice(0, 260);
}

function registryTargetsJson(targets: RegistryTarget[]): string {
  return targets
    .map(
      (target) =>
        `@{ path = ${psLiteral(target.path)}; name = ${psLiteral(target.name)}; value = ${
          typeof target.value === 'number' ? target.value : psLiteral(target.value)
        }; valueType = ${psLiteral(target.valueType)} }`
    )
    .join(', ');
}

function snapshotJson(snapshots: RegistrySnapshot[]): string {
  return snapshots
    .map(
      (snapshot) =>
        `@{ path = ${psLiteral(snapshot.path)}; name = ${psLiteral(snapshot.name)}; existed = $${
          snapshot.exists ? 'true' : 'false'
        }; value = ${
          snapshot.value === null
            ? '$null'
            : typeof snapshot.value === 'number'
              ? snapshot.value
              : psLiteral(snapshot.value)
        }; valueType = ${psLiteral(snapshot.valueType)} }`
    )
    .join(', ');
}

async function readRegistry(targets: RegistryTarget[]): Promise<RegistrySnapshot[]> {
  if (!targets.length) return [];
  const script = `
$targets = @(${registryTargetsJson(targets)})
$out = @()
foreach ($t in $targets) {
  $exists = $false
  $value = $null
  $kind = 'dword'
  try {
    $value = Get-ItemPropertyValue -LiteralPath $t.path -Name $t.name -ErrorAction Stop
    $exists = $true
    if ($value -is [string]) { $kind = 'string' }
    elseif ($value -is [long]) { $kind = 'qword' }
    elseif ($value -is [int]) { $kind = 'dword' }
    else { $value = "$value"; $kind = 'string' }
  } catch {
    $exists = $false
    $value = $null
  }
  $out += @{ path = $t.path; name = $t.name; exists = $exists; value = $value; valueType = $kind }
}
ConvertTo-Json -InputObject @($out) -Compress -Depth 5
`;
  const raw = await runPs(script);
  return asArray(parseJson<RegistrySnapshot | RegistrySnapshot[]>(raw));
}

async function writeRegistry(targets: RegistryTarget[]): Promise<void> {
  if (!targets.length) return;
  const script = `
$targets = @(${registryTargetsJson(targets)})
foreach ($t in $targets) {
  if (-not (Test-Path -LiteralPath $t.path)) {
    New-Item -Path $t.path -Force | Out-Null
  }
  if ($t.valueType -eq 'dword') {
    New-ItemProperty -LiteralPath $t.path -Name $t.name -PropertyType DWord -Value ([int]$t.value) -Force | Out-Null
  } elseif ($t.valueType -eq 'qword') {
    New-ItemProperty -LiteralPath $t.path -Name $t.name -PropertyType QWord -Value ([long]$t.value) -Force | Out-Null
  } else {
    New-ItemProperty -LiteralPath $t.path -Name $t.name -PropertyType String -Value ([string]$t.value) -Force | Out-Null
  }
}
Write-Output 'ok'
`;
  await runPs(script);
}

async function restoreRegistry(records: BackupRecord[]): Promise<void> {
  const entries = records.filter(
    (record): record is Extract<BackupRecord, { kind: 'registry' }> => record.kind === 'registry'
  );
  if (!entries.length) return;
  const snapshots: RegistrySnapshot[] = entries.map((entry) => ({
    path: entry.path,
    name: entry.name,
    exists: entry.existed,
    value: entry.value,
    valueType: entry.valueType
  }));
  const script = `
$targets = @(${snapshotJson(snapshots)})
foreach ($t in $targets) {
  if ($t.existed) {
    if (-not (Test-Path -LiteralPath $t.path)) {
      New-Item -Path $t.path -Force | Out-Null
    }
    if ($t.valueType -eq 'dword') {
      New-ItemProperty -LiteralPath $t.path -Name $t.name -PropertyType DWord -Value ([int]$t.value) -Force | Out-Null
    } elseif ($t.valueType -eq 'qword') {
      New-ItemProperty -LiteralPath $t.path -Name $t.name -PropertyType QWord -Value ([long]$t.value) -Force | Out-Null
    } else {
      New-ItemProperty -LiteralPath $t.path -Name $t.name -PropertyType String -Value ([string]$t.value) -Force | Out-Null
    }
  } else {
    if (Test-Path -LiteralPath $t.path) {
      $key = Get-Item -LiteralPath $t.path -ErrorAction Stop
      $current = $key.GetValue($t.name, $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
      if ($null -ne $current) {
        Remove-ItemProperty -LiteralPath $t.path -Name $t.name -ErrorAction Stop
      }
    }
  }
}
Write-Output 'ok'
`;
  await runPs(script);
}

async function applyRegistryTweak(id: TweakId, targets: RegistryTarget[]): Promise<BackupRecord[]> {
  const before = await readRegistry(targets);
  const records: BackupRecord[] = before.map((snapshot) => ({
    kind: 'registry',
    path: snapshot.path,
    name: snapshot.name,
    existed: snapshot.exists,
    value: snapshot.value,
    valueType: snapshot.valueType
  }));

  const state = getState();
  state.backups[id] = records;
  saveState();

  try {
    await writeRegistry(targets);
  } catch (error) {
    let rolledBack = false;
    try {
      await restoreRegistry(records);
      rolledBack = true;
    } catch {
      /* keep the backup so the user can retry the restore */
    }
    if (rolledBack) {
      delete state.backups[id];
    } else if (tweakById(id).requiresRestart) {
      state.pendingRestart = true;
      state.pendingRestartAt = Date.now();
    }
    saveState();
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      rolledBack
        ? detail
        : `${detail} The previous values were kept as a restore point.`
    );
  }
  return records;
}

async function applyPowerPlan(): Promise<BackupRecord[]> {
  const script = `
$current = (powercfg /getactivescheme) -join ' '
$old = ''
if ($current -match '([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})') {
  $old = $Matches[1]
}
if (-not $old) { throw 'Could not read the active power plan.' }

$used = 'Ultimate'
$ultimate = '${ULTIMATE_PLAN}'
powercfg /setactive $ultimate 2>$null
$active = ($LASTEXITCODE -eq 0)

if (-not $active) {
  $dup = powercfg -duplicatescheme $ultimate 2>$null
  $newGuid = ''
  foreach ($line in @($dup)) {
    if ("$line" -match '([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})') {
      $newGuid = $Matches[1]
      break
    }
  }
  if ($newGuid) {
    powercfg /setactive $newGuid 2>$null
    $active = ($LASTEXITCODE -eq 0)
  }
}

if (-not $active) {
  powercfg /setactive '${HIGH_PERFORMANCE_PLAN}' 2>$null
  $active = ($LASTEXITCODE -eq 0)
  if ($active) { $used = 'High Performance' }
}

if (-not $active) { throw 'Windows rejected every performance power plan.' }
Write-Output "$old|$used"
`;
  const output = await runPs(script, 30_000);
  const guid = output.match(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/)?.[0];
  return [{ kind: 'power', guid: guid ?? '', fallback: /High Performance/i.test(output) }];
}

async function restorePowerPlan(guid: string): Promise<void> {
  if (!guid) return;
  await runPs(`powercfg /setactive ${psLiteral(guid)}; if ($LASTEXITCODE -ne 0) { throw 'Could not restore the previous power plan.' }`);
}

async function activeAdapters(): Promise<string[]> {
  const raw = await runPs(`
$adapters = @(Get-NetAdapter -Physical -ErrorAction Stop | Where-Object { $_.Status -eq 'Up' } | Select-Object -ExpandProperty Name)
ConvertTo-Json -InputObject @($adapters) -Compress
`);
  return asArray(parseJson<string | string[]>(raw)).filter(Boolean);
}

async function readDns(aliases: string[]): Promise<{ alias: string; servers: string[] }[]> {
  const script = `
$names = @(${aliases.map(psLiteral).join(', ')})
$out = @()
foreach ($name in $names) {
  $servers = @()
  try {
    $servers = @((Get-DnsClientServerAddress -InterfaceAlias $name -AddressFamily IPv4 -ErrorAction Stop).ServerAddresses)
  } catch {
    $servers = @()
  }
  $out += @{ alias = $name; servers = @($servers) }
}
ConvertTo-Json -InputObject @($out) -Compress -Depth 4
`;
  const raw = await runPs(script);
  return asArray(parseJson<{ alias: string; servers: string | string[] } | { alias: string; servers: string | string[] }[]>(raw)).map(
    (entry) => ({
      alias: entry.alias,
      servers: asArray(entry.servers).filter(Boolean)
    })
  );
}

async function setCloudflareDns(aliases: string[]): Promise<void> {
  const script = `
$names = @(${aliases.map(psLiteral).join(', ')})
foreach ($name in $names) {
  Set-DnsClientServerAddress -InterfaceAlias $name -AddressFamily IPv4 -ServerAddresses @('1.1.1.1', '1.0.0.1') -ErrorAction Stop
}
ipconfig /flushdns | Out-Null
Write-Output 'ok'
`;
  await runPs(script, 30_000);
}

async function restoreDns(adapters: { alias: string; servers: string[] }[]): Promise<void> {
  if (!adapters.length) return;
  const entries = adapters
    .map(
      (adapter) =>
        `@{ alias = ${psLiteral(adapter.alias)}; servers = @(${adapter.servers.map(psLiteral).join(', ')}) }`
    )
    .join(', ');
  const script = `
$adapters = @(${entries})
$failures = @()
foreach ($adapter in $adapters) {
  try {
    if (@($adapter.servers).Count -gt 0) {
      Set-DnsClientServerAddress -InterfaceAlias $adapter.alias -AddressFamily IPv4 -ServerAddresses @($adapter.servers) -ErrorAction Stop
    } else {
      Set-DnsClientServerAddress -InterfaceAlias $adapter.alias -AddressFamily IPv4 -ResetServerAddresses -ErrorAction Stop
    }
  } catch {
    $failures += "$($adapter.alias): $($_.Exception.Message)"
  }
}
ipconfig /flushdns | Out-Null
if ($failures.Count -gt 0) { throw ($failures -join ' | ') }
Write-Output 'ok'
`;
  await runPs(script, 30_000);
}

async function applyDnsTweak(): Promise<BackupRecord[]> {
  const adapters = await activeAdapters();
  if (!adapters.length) throw new Error('No active physical network adapter was found.');
  const backup = await readDns(adapters);
  const state = getState();
  state.backups.dns = [{ kind: 'dns', adapters: backup }];
  saveState();
  try {
    await setCloudflareDns(adapters);
  } catch (error) {
    let rolledBack = false;
    try {
      await restoreDns(backup);
      rolledBack = true;
    } catch {
      /* keep the backup so the user can retry the restore */
    }
    if (rolledBack) delete state.backups.dns;
    saveState();
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      rolledBack
        ? detail
        : `${detail} The previous DNS servers were kept as a restore point.`
    );
  }
  return [{ kind: 'dns', adapters: backup }];
}

async function nagleTargets(): Promise<RegistryTarget[]> {
  const raw = await runPs(`
$base = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces'
$guids = @()
if (Test-Path -LiteralPath $base) {
  foreach ($key in Get-ChildItem -LiteralPath $base -ErrorAction SilentlyContinue) {
    try {
      $props = Get-ItemProperty -LiteralPath $key.PSPath -ErrorAction Stop
      if ($props.IPEnabled -eq 1) { $guids += $key.PSChildName }
    } catch {}
  }
}
ConvertTo-Json -InputObject @($guids) -Compress
`);
  const guids = asArray(parseJson<string | string[]>(raw)).filter(Boolean);
  if (!guids.length) throw new Error('No IP-enabled adapters were found for the Nagle tweak.');
  const targets: RegistryTarget[] = [];
  for (const guid of guids) {
    const base = `HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces\\${guid}`;
    targets.push({ path: base, name: 'TcpAckFrequency', value: 1, valueType: 'dword' });
    targets.push({ path: base, name: 'TCPNoDelay', value: 1, valueType: 'dword' });
  }
  return targets;
}

const APPLIERS: Record<TweakId, () => Promise<BackupRecord[]>> = {
  'power-plan': applyPowerPlan,
  'gpu-scheduling': () =>
    applyRegistryTweak('gpu-scheduling', [
      {
        path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers',
        name: 'HwSchMode',
        value: 2,
        valueType: 'dword'
      }
    ]),
  'game-mode': () =>
    applyRegistryTweak('game-mode', [
      {
        path: 'HKCU:\\Software\\Microsoft\\GameBar',
        name: 'AutoGameModeEnabled',
        value: 1,
        valueType: 'dword'
      },
      {
        path: 'HKCU:\\Software\\Microsoft\\GameBar',
        name: 'AllowAutoGameMode',
        value: 1,
        valueType: 'dword'
      }
    ]),
  'game-dvr': () =>
    applyRegistryTweak('game-dvr', [
      {
        path: 'HKCU:\\System\\GameConfigStore',
        name: 'GameDVR_Enabled',
        value: 0,
        valueType: 'dword'
      },
      {
        path: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR',
        name: 'AppCaptureEnabled',
        value: 0,
        valueType: 'dword'
      }
    ]),
  'visual-effects': () =>
    applyRegistryTweak('visual-effects', [
      {
        path: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects',
        name: 'VisualFXSetting',
        value: 2,
        valueType: 'dword'
      }
    ]),
  'mouse-accel': () =>
    applyRegistryTweak('mouse-accel', [
      { path: 'HKCU:\\Control Panel\\Mouse', name: 'MouseSpeed', value: '0', valueType: 'string' },
      {
        path: 'HKCU:\\Control Panel\\Mouse',
        name: 'MouseThreshold1',
        value: '0',
        valueType: 'string'
      },
      {
        path: 'HKCU:\\Control Panel\\Mouse',
        name: 'MouseThreshold2',
        value: '0',
        valueType: 'string'
      }
    ]),
  'power-throttling': () =>
    applyRegistryTweak('power-throttling', [
      {
        path: 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling',
        name: 'PowerThrottlingOff',
        value: 1,
        valueType: 'dword'
      }
    ]),
  'network-throttling': () =>
    applyRegistryTweak('network-throttling', [
      {
        path: 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile',
        name: 'NetworkThrottlingIndex',
        value: -1,
        valueType: 'dword'
      },
      {
        path: 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile',
        name: 'SystemResponsiveness',
        value: 10,
        valueType: 'dword'
      }
    ]),
  nagle: async () => applyRegistryTweak('nagle', await nagleTargets()),
  dns: applyDnsTweak
};

function recomputePendingRestart(): void {
  const state = getState();
  state.pendingRestart = Object.entries(state.backups).some(([id, records]) => {
    if (!records || records.length === 0) return false;
    if (!(TWEAK_IDS as string[]).includes(id)) return false;
    return Boolean(tweakById(id as TweakId).requiresRestart);
  });
  state.pendingRestartAt = state.pendingRestart ? state.pendingRestartAt ?? Date.now() : null;
}

export async function listTweaks(): Promise<TweakStatus[]> {
  const state = getState();
  const admin = DEMO ? true : await getAdminState();
  return TWEAKS.map((tweak) => ({
    ...tweak,
    applied: Boolean(state.backups[tweak.id]?.length),
    available: DEMO || admin
  }));
}

async function applyOne(id: TweakId): Promise<ActionResult> {
  const meta = tweakById(id);
  const state = getState();

  if (state.backups[id]?.length) {
    return { ok: true, changed: false, message: `${meta.name} is already applied.` };
  }

  if (DEMO) {
    state.backups[id] = [{ kind: 'demo' }];
    if (meta.requiresRestart) {
      state.pendingRestart = true;
      state.pendingRestartAt = Date.now();
    }
    saveState();
    addLog('tweak', 'ok', `Applied ${meta.name} (preview).`);
    return { ok: true, changed: true, message: `${meta.name} applied (preview).` };
  }

  if (!(await getAdminState())) {
    return {
      ok: false,
      message: 'Administrator rights are required. Relaunch Flower as administrator and try again.'
    };
  }

  try {
    const records = await APPLIERS[id]();
    state.backups[id] = records;
    if (meta.requiresRestart) {
      state.pendingRestart = true;
      state.pendingRestartAt = Date.now();
    }
    saveState();
    const powerFallback = records[0]?.kind === 'power' && records[0].fallback;
    const appliedLabel = powerFallback ? 'High Performance power plan' : meta.name;
    addLog('tweak', 'ok', `Applied ${appliedLabel}.`);
    return {
      ok: true,
      changed: true,
      message: meta.requiresRestart
        ? `${appliedLabel} applied. Restart Windows to finish.`
        : powerFallback
          ? `${appliedLabel} applied. Ultimate Performance is not available on this Windows edition.`
          : `${appliedLabel} applied.`
    };
  } catch (error) {
    addLog('tweak', 'error', `${meta.name} failed: ${cleanError(error)}`);
    return { ok: false, message: `${meta.name} failed: ${cleanError(error)}` };
  }
}

export async function applyTweak(id: TweakId): Promise<ActionResult> {
  return applyOne(id);
}

async function revertOne(id: TweakId, quiet = false): Promise<ActionResult> {
  const meta = tweakById(id);
  const state = getState();
  const records = state.backups[id];
  if (!records?.length) {
    return { ok: true, changed: false, message: `${meta.name} is not applied.` };
  }

  if (DEMO) {
    delete state.backups[id];
    recomputePendingRestart();
    saveState();
    if (!quiet) addLog('tweak', 'ok', `Reverted ${meta.name} (preview).`);
    return { ok: true, changed: true, message: `${meta.name} reverted (preview).` };
  }

  if (!(await getAdminState())) {
    return { ok: false, message: 'Administrator rights are required to restore this tweak.' };
  }

  try {
    for (const record of [...records].reverse()) {
      if (record.kind === 'registry') await restoreRegistry([record]);
      else if (record.kind === 'dns') await restoreDns(record.adapters);
      else if (record.kind === 'power') await restorePowerPlan(record.guid);
    }
    delete state.backups[id];
    recomputePendingRestart();
    saveState();
    if (!quiet) addLog('tweak', 'ok', `Reverted ${meta.name}.`);
    return { ok: true, changed: true, message: `${meta.name} reverted.` };
  } catch (error) {
    addLog('tweak', 'error', `Restore failed for ${meta.name}: ${cleanError(error)}`);
    return { ok: false, message: `Could not restore ${meta.name}: ${cleanError(error)}` };
  }
}

export async function revertTweak(id: TweakId): Promise<ActionResult> {
  return revertOne(id);
}

export async function applyProfile(id: ProfileId): Promise<ActionResult> {
  const profile = profileById(id);
  const state = getState();
  let changed = 0;
  const failures: string[] = [];

  for (const tweakId of profile.tweaks) {
    if (state.backups[tweakId]?.length) continue;
    const result = await applyOne(tweakId);
    if (result.ok && result.changed) changed += 1;
    else if (!result.ok) failures.push(result.message);
  }

  if (!changed && !failures.length) {
    return { ok: true, changed: false, message: `${profile.name} is already fully applied.` };
  }

  const summary = [
    changed ? `${changed} tweak${changed === 1 ? '' : 's'} applied` : null,
    failures.length ? `${failures.length} failed` : null
  ]
    .filter(Boolean)
    .join(' · ');

  addLog(
    'profile',
    failures.length ? 'warn' : 'ok',
    `${profile.name} profile: ${summary || 'no changes'}.`
  );

  return {
    ok: failures.length === 0,
    changed: changed > 0,
    message: failures.length
      ? `${summary}. ${failures[0]}`
      : `${summary}.${profile.restart ? ' Restart Windows to finish.' : ''}`
  };
}

export async function revertAll(): Promise<ActionResult> {
  const state = getState();
  const ids = Object.keys(state.backups).filter((id) => state.backups[id as TweakId]?.length);
  if (!ids.length) return { ok: true, changed: false, message: 'Nothing is applied, so there is nothing to restore.' };

  if (!DEMO && !(await getAdminState())) {
    return { ok: false, message: 'Administrator rights are required to restore your system.' };
  }

  let restored = 0;
  const failures: string[] = [];
  for (const id of [...ids].reverse()) {
    const result = await revertOne(id as TweakId, true);
    if (result.ok) restored += 1;
    else failures.push(result.message);
  }

  const summary = [
    restored ? `${restored} tweak${restored === 1 ? '' : 's'} restored` : null,
    failures.length ? `${failures.length} failed` : null
  ]
    .filter(Boolean)
    .join(' · ');

  addLog('system', failures.length ? 'warn' : 'ok', `Restore all: ${summary}.`);
  return {
    ok: failures.length === 0,
    changed: restored > 0,
    message: failures.length ? `${summary}. ${failures[0]}` : `${summary}.`
  };
}

export async function flushDns(): Promise<ActionResult> {
  if (DEMO) {
    addLog('system', 'ok', 'Flushed the DNS resolver cache (preview).');
    return { ok: true, changed: true, message: 'DNS resolver cache flushed (preview).' };
  }
  try {
    await runPs('ipconfig /flushdns | Out-Null; Write-Output "ok"');
    addLog('system', 'ok', 'Flushed the DNS resolver cache.');
    return { ok: true, changed: true, message: 'DNS resolver cache flushed.' };
  } catch (error) {
    addLog('system', 'error', `DNS flush failed: ${cleanError(error)}`);
    return { ok: false, message: `DNS flush failed: ${cleanError(error)}` };
  }
}
