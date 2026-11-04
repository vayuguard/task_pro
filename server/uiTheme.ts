export type WorkProfileId =
  | 'developer'
  | 'designer'
  | 'sales'
  | 'admin'
  | 'executive'
  | 'accountant'
  | 'assembly';

export type UiThemeId =
  | 'dev-terminal'
  | 'dev-vscode'
  | 'dev-github'
  | 'dev-matrix'
  | 'dev-dracula'
  | 'design-figma'
  | 'design-pastel'
  | 'design-noir'
  | 'design-gallery'
  | 'design-neon'
  | 'sales-pipeline'
  | 'sales-crm'
  | 'sales-closer'
  | 'sales-quota'
  | 'sales-hustle'
  | 'admin-ops'
  | 'admin-slate'
  | 'admin-roster'
  | 'admin-support'
  | 'admin-control'
  | 'exec-boardroom'
  | 'exec-platinum'
  | 'exec-midnight'
  | 'exec-investor'
  | 'exec-summit'
  | 'acct-ledger'
  | 'acct-balance'
  | 'acct-audit'
  | 'acct-sheet'
  | 'acct-fiscal'
  | 'asm-shopfloor'
  | 'asm-safety'
  | 'asm-steel'
  | 'asm-hivis'
  | 'asm-line';

const PROFILE_DEFAULT: Record<WorkProfileId, UiThemeId> = {
  developer: 'dev-terminal',
  designer: 'design-figma',
  sales: 'sales-pipeline',
  admin: 'admin-ops',
  executive: 'exec-boardroom',
  accountant: 'acct-ledger',
  assembly: 'asm-shopfloor'
};

const THEME_TO_PROFILE: Record<UiThemeId, WorkProfileId> = {
  'dev-terminal': 'developer',
  'dev-vscode': 'developer',
  'dev-github': 'developer',
  'dev-matrix': 'developer',
  'dev-dracula': 'developer',
  'design-figma': 'designer',
  'design-pastel': 'designer',
  'design-noir': 'designer',
  'design-gallery': 'designer',
  'design-neon': 'designer',
  'sales-pipeline': 'sales',
  'sales-crm': 'sales',
  'sales-closer': 'sales',
  'sales-quota': 'sales',
  'sales-hustle': 'sales',
  'admin-ops': 'admin',
  'admin-slate': 'admin',
  'admin-roster': 'admin',
  'admin-support': 'admin',
  'admin-control': 'admin',
  'exec-boardroom': 'executive',
  'exec-platinum': 'executive',
  'exec-midnight': 'executive',
  'exec-investor': 'executive',
  'exec-summit': 'executive',
  'acct-ledger': 'accountant',
  'acct-balance': 'accountant',
  'acct-audit': 'accountant',
  'acct-sheet': 'accountant',
  'acct-fiscal': 'accountant',
  'asm-shopfloor': 'assembly',
  'asm-safety': 'assembly',
  'asm-steel': 'assembly',
  'asm-hivis': 'assembly',
  'asm-line': 'assembly'
};

export const UI_THEME_IDS = Object.keys(THEME_TO_PROFILE) as UiThemeId[];
export const WORK_PROFILE_IDS = Object.keys(PROFILE_DEFAULT) as WorkProfileId[];

export function isUiThemeId(value: unknown): value is UiThemeId {
  return typeof value === 'string' && value in THEME_TO_PROFILE;
}

export function isWorkProfileId(value: unknown): value is WorkProfileId {
  return typeof value === 'string' && value in PROFILE_DEFAULT;
}

/** Legacy flat ids (developer, admin, …) or new variant ids. */
export function migrateLegacyThemeId(value: unknown): UiThemeId | null {
  if (isUiThemeId(value)) return value;
  if (isWorkProfileId(value)) return PROFILE_DEFAULT[value];
  return null;
}

export function normalizeWorkProfile(value: unknown, fallback: WorkProfileId = 'admin'): WorkProfileId {
  if (isWorkProfileId(value)) return value;
  if (isUiThemeId(value)) return THEME_TO_PROFILE[value];
  return fallback;
}

export function normalizeUiTheme(
  value: unknown,
  profileOrFallback: WorkProfileId | UiThemeId = 'admin'
): UiThemeId {
  const profile = isWorkProfileId(profileOrFallback)
    ? profileOrFallback
    : isUiThemeId(profileOrFallback)
      ? THEME_TO_PROFILE[profileOrFallback]
      : 'admin';
  const migrated = migrateLegacyThemeId(value);
  if (migrated && THEME_TO_PROFILE[migrated] === profile) return migrated;
  return PROFILE_DEFAULT[profile];
}

export function themeBelongsToProfile(themeId: unknown, profileId: unknown): boolean {
  return isUiThemeId(themeId) && isWorkProfileId(profileId) && THEME_TO_PROFILE[themeId] === profileId;
}

export function normalizeThemeMode(value: unknown): 'light' | 'dark' | 'system' | undefined {
  if (value === 'light' || value === 'dark' || value === 'system') return value;
  return undefined;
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
  return map[profile];
}

export function defaultThemeForProfile(profile: WorkProfileId): UiThemeId {
  return PROFILE_DEFAULT[profile];
}
