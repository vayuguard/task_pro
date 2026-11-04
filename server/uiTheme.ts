export type UiThemeId =
  | 'developer'
  | 'designer'
  | 'sales'
  | 'admin'
  | 'executive'
  | 'accountant'
  | 'assembly';

export const UI_THEME_IDS: UiThemeId[] = [
  'developer',
  'designer',
  'sales',
  'admin',
  'executive',
  'accountant',
  'assembly'
];

export function isUiThemeId(value: unknown): value is UiThemeId {
  return typeof value === 'string' && (UI_THEME_IDS as string[]).includes(value);
}

export function normalizeUiTheme(value: unknown, fallback: UiThemeId = 'admin'): UiThemeId {
  return isUiThemeId(value) ? value : fallback;
}

export function normalizeThemeMode(value: unknown): 'light' | 'dark' | 'system' | undefined {
  if (value === 'light' || value === 'dark' || value === 'system') return value;
  return undefined;
}

export function jobTitleForProfile(profile: UiThemeId): string {
  const map: Record<UiThemeId, string> = {
    developer: 'Developer',
    designer: 'Designer',
    sales: 'Sales',
    admin: 'Admin',
    executive: 'Executive',
    accountant: 'Accountant',
    assembly: 'Assembly'
  };
  return map[profile];
}
