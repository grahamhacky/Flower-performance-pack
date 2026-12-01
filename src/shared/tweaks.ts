import type { ProfileId, TweakGroup, TweakId, TweakMeta } from './types';

export const TWEAKS: TweakMeta[] = [
  {
    id: 'power-plan',
    name: 'Ultimate performance power plan',
    blurb: 'Keeps CPU clocks high while you play instead of letting Windows park them.',
    group: 'power'
  },
  {
    id: 'gpu-scheduling',
    name: 'Hardware GPU scheduling',
    blurb: 'Hands VRAM scheduling to the graphics driver. Takes effect after a restart.',
    group: 'power',
    requiresRestart: true,
    advanced: true
  },
  {
    id: 'game-mode',
    name: 'Windows Game Mode',
    blurb: 'Tells Windows to prioritise the foreground game and hold background work.',
    group: 'windows'
  },
  {
    id: 'game-dvr',
    name: 'Game DVR background capture',
    blurb: 'Stops background recording from using GPU time you paid for.',
    group: 'windows'
  },
  {
    id: 'visual-effects',
    name: 'Best-performance visuals',
    blurb: 'Drops window animations and transparency for a lighter desktop.',
    group: 'windows'
  },
  {
    id: 'mouse-accel',
    name: 'Pointer acceleration',
    blurb: 'Removes Windows pointer acceleration so aim maps 1:1 with your hand.',
    group: 'windows'
  },
  {
    id: 'power-throttling',
    name: 'Power throttling',
    blurb: 'Stops Windows from throttling background CPU work. Restart to apply.',
    group: 'power',
    requiresRestart: true,
    advanced: true
  },
  {
    id: 'network-throttling',
    name: 'Multimedia network throttle',
    blurb: 'Removes the network limiter Windows applies to games. Restart to apply.',
    group: 'network',
    requiresRestart: true,
    advanced: true
  },
  {
    id: 'nagle',
    name: 'Nagle delay',
    blurb: 'Sends small packets immediately on active adapters. Restart to apply.',
    group: 'network',
    requiresRestart: true,
    advanced: true
  },
  {
    id: 'dns',
    name: 'Low-latency DNS',
    blurb: "Moves active adapters' IPv4 DNS to Cloudflare and flushes the resolver cache.",
    group: 'network'
  }
];

export const TWEAK_GROUPS: { id: TweakGroup; label: string; caption: string }[] = [
  { id: 'power', label: 'Power & GPU', caption: 'Clock behaviour and scheduler' },
  { id: 'windows', label: 'Windows & input', caption: 'Foreground priority and pointer feel' },
  { id: 'network', label: 'Network stack', caption: 'Packet handling and resolution' }
];

export const PROFILES: {
  id: ProfileId;
  name: string;
  tagline: string;
  description: string;
  tweaks: TweakId[];
  restart: boolean;
}[] = [
  {
    id: 'balanced',
    name: 'Balanced',
    tagline: 'Everyday speed',
    description: 'Low-risk tuning for daily play. No restart required.',
    tweaks: ['power-plan', 'game-mode', 'game-dvr', 'visual-effects', 'dns'],
    restart: false
  },
  {
    id: 'competitive',
    name: 'Competitive',
    tagline: 'Ranked play',
    description: 'Adds pointer precision and removes the multimedia network throttle.',
    tweaks: ['power-plan', 'game-mode', 'game-dvr', 'visual-effects', 'mouse-accel', 'dns', 'network-throttling'],
    restart: true
  },
  {
    id: 'maximum',
    name: 'Maximum',
    tagline: 'Everything, reversible',
    description: 'All ten tweaks, including GPU scheduling, Nagle and power throttling.',
    tweaks: TWEAKS.map((tweak) => tweak.id),
    restart: true
  }
];

export const TWEAK_IDS = TWEAKS.map((tweak) => tweak.id);

export function tweakById(id: TweakId): TweakMeta {
  const found = TWEAKS.find((tweak) => tweak.id === id);
  if (!found) throw new Error(`Unknown tweak: ${id}`);
  return found;
}

export function profileById(id: ProfileId) {
  const found = PROFILES.find((profile) => profile.id === id);
  if (!found) throw new Error(`Unknown profile: ${id}`);
  return found;
}
