export type UiThemeId =
  | 'developer'
  | 'designer'
  | 'sales'
  | 'admin'
  | 'executive'
  | 'accountant'
  | 'assembly';

export type WorkProfileId = UiThemeId;

export interface ThemePack {
  id: UiThemeId;
  label: string;
  shortLabel: string;
  description: string;
  recommendedFor: string;
  defaultMode: 'light' | 'dark' | 'system';
  motion: 'snappy' | 'soft' | 'steady' | 'punchy';
  density: 'compact' | 'comfortable' | 'airy';
  swatches: { accent: string; surface: string; sidebar: string; ink: string };
}

export const THEME_PACKS: ThemePack[] = [
  {
    id: 'developer',
    label: 'Developer',
    shortLabel: 'Dev',
    description: 'Terminal-inspired focus mode: sharp edges, cyan signal, mono accents.',
    recommendedFor: 'Developers & engineers',
    defaultMode: 'dark',
    motion: 'snappy',
    density: 'compact',
    swatches: { accent: '#22d3ee', surface: '#070b12', sidebar: '#04070c', ink: '#e2e8f0' }
  },
  {
    id: 'designer',
    label: 'Creative',
    shortLabel: 'Design',
    description: 'Gallery calm: soft radius, coral pulse, generous whitespace.',
    recommendedFor: 'Designers & creatives',
    defaultMode: 'light',
    motion: 'soft',
    density: 'airy',
    swatches: { accent: '#e11d48', surface: '#faf6f3', sidebar: '#1a1216', ink: '#1c1418' }
  },
  {
    id: 'sales',
    label: 'Sales',
    shortLabel: 'Sales',
    description: 'Target-driven energy: amber heat, bold stats, quick actions.',
    recommendedFor: 'Sales & business development',
    defaultMode: 'light',
    motion: 'punchy',
    density: 'comfortable',
    swatches: { accent: '#f97316', surface: '#fffaf5', sidebar: '#1a120c', ink: '#1a1410' }
  },
  {
    id: 'admin',
    label: 'Admin',
    shortLabel: 'Admin',
    description: 'Operations clarity: teal structure, balanced density, clean tables.',
    recommendedFor: 'Administrators',
    defaultMode: 'system',
    motion: 'steady',
    density: 'comfortable',
    swatches: { accent: '#0d9488', surface: '#f4f7fb', sidebar: '#0c1524', ink: '#0f172a' }
  },
  {
    id: 'executive',
    label: 'Executive',
    shortLabel: 'Exec',
    description: 'Boardroom presence: navy depth, gold signal, dense overview.',
    recommendedFor: 'Owners & senior leadership',
    defaultMode: 'dark',
    motion: 'steady',
    density: 'compact',
    swatches: { accent: '#d4af37', surface: '#07090f', sidebar: '#04060a', ink: '#f0ece2' }
  },
  {
    id: 'accountant',
    label: 'Accountant',
    shortLabel: 'Finance',
    description: 'Ledger-first clarity: ink lines, emerald totals, precise tabular feel.',
    recommendedFor: 'Accountants & finance',
    defaultMode: 'light',
    motion: 'steady',
    density: 'compact',
    swatches: { accent: '#047857', surface: '#f7f8f5', sidebar: '#111827', ink: '#111827' }
  },
  {
    id: 'assembly',
    label: 'Assembly',
    shortLabel: 'Factory',
    description: 'Shop-floor ready: high contrast, safety yellow, large tap targets.',
    recommendedFor: 'Factory & assembly teams',
    defaultMode: 'light',
    motion: 'punchy',
    density: 'comfortable',
    swatches: { accent: '#ca8a04', surface: '#f4f4f0', sidebar: '#1c1917', ink: '#1c1917' }
  }
];

export const UI_THEME_IDS: UiThemeId[] = THEME_PACKS.map((p) => p.id);

export function isUiThemeId(value: unknown): value is UiThemeId {
  return typeof value === 'string' && (UI_THEME_IDS as string[]).includes(value);
}

export function getThemePack(id: UiThemeId | string | null | undefined): ThemePack {
  const found = THEME_PACKS.find((p) => p.id === id);
  return found || THEME_PACKS.find((p) => p.id === 'admin')!;
}

export function recommendedThemeForProfile(profile: WorkProfileId | string): UiThemeId {
  if (isUiThemeId(profile)) return profile;
  const key = String(profile || '').toLowerCase();
  if (key.includes('develop') || key.includes('engineer') || key.includes('coder')) return 'developer';
  if (key.includes('design') || key.includes('creative')) return 'designer';
  if (key.includes('sale') || key.includes('business') || key.includes('bd')) return 'sales';
  if (key.includes('account') || key.includes('finance') || key.includes('ledger')) return 'accountant';
  if (key.includes('assembl') || key.includes('factor') || key.includes('shop') || key.includes('floor')) {
    return 'assembly';
  }
  if (key.includes('super') || key.includes('exec') || key.includes('owner')) return 'executive';
  if (key.includes('admin')) return 'admin';
  return 'admin';
}

export function jobTitleForProfile(profile: WorkProfileId): string {
  const map: Record<WorkProfileId, string> = {
    developer: 'Developer',
    designer: 'Designer',
    sales: 'Sales',
    admin: 'Admin',
    executive: 'Executive',
    accountant: 'Accountant',
    assembly: 'Assembly'
  };
  return map[profile] || 'Employee';
}

export function defaultUiThemeForAuthRole(_role: 'admin' | 'employee' | string): UiThemeId {
  return 'admin';
}

export function sidebarLabelForTheme(id: UiThemeId): string {
  return getThemePack(id).shortLabel === 'Admin' ? 'by Vayuguard' : getThemePack(id).label;
}
