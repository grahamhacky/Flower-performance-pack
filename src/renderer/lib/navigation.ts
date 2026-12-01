import type { IconName } from '../components/Icons';

export type PageId = 'dashboard' | 'optimizer' | 'network' | 'processes' | 'activity' | 'settings';

export interface NavItem {
  id: PageId;
  label: string;
  index: string;
  icon: IconName;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', index: '01', icon: 'dashboard' },
  { id: 'optimizer', label: 'Optimizer', index: '02', icon: 'tune' },
  { id: 'network', label: 'Network', index: '03', icon: 'route' },
  { id: 'processes', label: 'Processes', index: '04', icon: 'pulse' },
  { id: 'activity', label: 'Activity', index: '05', icon: 'terminal' },
  { id: 'settings', label: 'Settings', index: '06', icon: 'settings' }
];

export function pageLabel(page: PageId): string {
  return NAV_ITEMS.find((item) => item.id === page)?.label ?? 'Dashboard';
}
