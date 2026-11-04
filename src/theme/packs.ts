export type UiThemeId = 'developer' | 'designer' | 'sales' | 'admin' | 'executive';
export type WorkProfileId = UiThemeId;

export interface ThemePack {
  id: UiThemeId;
  label: string;
  shortLabel: string;
  description: string;
  recommendedFor: string;
  defaultMode: 'light' | 'dark' | 'system';
  /** Preview swatches shown in the picker */
  swatches: { accent: string; surface: string; sidebar: string };
}

export const THEME_PACKS: ThemePack[] = [
  {
    id: 'developer',
    label: 'Developer',
    shortLabel: 'Dev',
    description: 'Compact, focus-first workspace with cyan accents and mono details.',
    recommendedFor: 'Developers & engineers',
    defaultMode: 'dark',
    swatches: { accent: '#22d3ee', surface: '#0b1220', sidebar: '#060a12' }
  },
  {
    id: 'designer',
    label: 'Creative',
    shortLabel: 'Design',
    description: 'Airy surfaces, coral accents, and gallery-style cards.',
    recommendedFor: 'Designers & creatives',
    defaultMode: 'light',
    swatches: { accent: '#e11d48', surface: '#faf7f5', sidebar: '#1c1418' }
  },
  {
    id: 'sales',
    label: 'Sales',
    shortLabel: 'Sales',
    description: 'Energetic amber hierarchy for targets, follow-ups, and urgency.',
    recommendedFor: 'Sales & business development',
    defaultMode: 'light',
    swatches: { accent: '#ea580c', surface: '#faf8f5', sidebar: '#1a1410' }
  },
  {
    id: 'admin',
    label: 'Admin',
    shortLabel: 'Admin',
    description: 'Clean teal operations view for team and attendance oversight.',
    recommendedFor: 'Administrators',
    defaultMode: 'system',
    swatches: { accent: '#0d9488', surface: '#f6f8fb', sidebar: '#0e1729' }
  },
  {
    id: 'executive',
    label: 'Executive',
    shortLabel: 'Exec',
    description: 'Navy and gold chrome for org-wide overview and control.',
    recommendedFor: 'Owners & senior leadership',
    defaultMode: 'dark',
    swatches: { accent: '#c4a35a', surface: '#0a0e18', sidebar: '#060810' }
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

/** Recommended theme when admin picks a work-profile label on create. */
export function recommendedThemeForProfile(profile: WorkProfileId | string): UiThemeId {
  if (isUiThemeId(profile)) return profile;
  const key = String(profile || '').toLowerCase();
  if (key.includes('develop') || key.includes('engineer') || key.includes('coder')) return 'developer';
  if (key.includes('design') || key.includes('creative')) return 'designer';
  if (key.includes('sale') || key.includes('business') || key.includes('bd')) return 'sales';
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
    executive: 'Executive'
  };
  return map[profile] || 'Employee';
}

export function defaultUiThemeForAuthRole(role: 'admin' | 'employee' | string): UiThemeId {
  return role === 'admin' ? 'admin' : 'admin';
}
