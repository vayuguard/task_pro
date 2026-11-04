/**
 * Work profile is assigned by admin and locked for the employee.
 * Within a profile, the employee may pick any of 4–5 authentic theme variants.
 */
export type WorkProfileId =
  | 'developer'
  | 'designer'
  | 'sales'
  | 'admin'
  | 'executive'
  | 'accountant'
  | 'assembly';

export type UiThemeId =
  // developer
  | 'dev-terminal'
  | 'dev-vscode'
  | 'dev-github'
  | 'dev-matrix'
  | 'dev-dracula'
  // designer
  | 'design-figma'
  | 'design-pastel'
  | 'design-noir'
  | 'design-gallery'
  | 'design-neon'
  // sales
  | 'sales-pipeline'
  | 'sales-crm'
  | 'sales-closer'
  | 'sales-quota'
  | 'sales-hustle'
  // admin
  | 'admin-ops'
  | 'admin-slate'
  | 'admin-roster'
  | 'admin-support'
  | 'admin-control'
  // executive
  | 'exec-boardroom'
  | 'exec-platinum'
  | 'exec-midnight'
  | 'exec-investor'
  | 'exec-summit'
  // accountant
  | 'acct-ledger'
  | 'acct-balance'
  | 'acct-audit'
  | 'acct-sheet'
  | 'acct-fiscal'
  // assembly
  | 'asm-shopfloor'
  | 'asm-safety'
  | 'asm-steel'
  | 'asm-hivis'
  | 'asm-line';

export interface ThemeVariant {
  id: UiThemeId;
  profile: WorkProfileId;
  label: string;
  description: string;
  defaultMode: 'light' | 'dark' | 'system';
  swatches: { accent: string; surface: string; sidebar: string; ink: string };
}

export interface WorkProfileMeta {
  id: WorkProfileId;
  label: string;
  shortLabel: string;
  recommendedFor: string;
  jobTitle: string;
  defaultTheme: UiThemeId;
}

export const WORK_PROFILES: WorkProfileMeta[] = [
  {
    id: 'developer',
    label: 'Developer',
    shortLabel: 'Dev',
    recommendedFor: 'Software engineers & coders',
    jobTitle: 'Developer',
    defaultTheme: 'dev-terminal'
  },
  {
    id: 'designer',
    label: 'Designer',
    shortLabel: 'Design',
    recommendedFor: 'UI/UX & creatives',
    jobTitle: 'Designer',
    defaultTheme: 'design-figma'
  },
  {
    id: 'sales',
    label: 'Sales',
    shortLabel: 'Sales',
    recommendedFor: 'Sales & business development',
    jobTitle: 'Sales',
    defaultTheme: 'sales-pipeline'
  },
  {
    id: 'admin',
    label: 'Admin',
    shortLabel: 'Admin',
    recommendedFor: 'Operations administrators',
    jobTitle: 'Admin',
    defaultTheme: 'admin-ops'
  },
  {
    id: 'executive',
    label: 'Executive',
    shortLabel: 'Exec',
    recommendedFor: 'Owners & senior leadership',
    jobTitle: 'Executive',
    defaultTheme: 'exec-boardroom'
  },
  {
    id: 'accountant',
    label: 'Accountant',
    shortLabel: 'Finance',
    recommendedFor: 'Accountants & finance',
    jobTitle: 'Accountant',
    defaultTheme: 'acct-ledger'
  },
  {
    id: 'assembly',
    label: 'Assembly',
    shortLabel: 'Factory',
    recommendedFor: 'Factory & assembly teams',
    jobTitle: 'Assembly',
    defaultTheme: 'asm-shopfloor'
  }
];

export const THEME_VARIANTS: ThemeVariant[] = [
  // —— Developer (coder) ——
  {
    id: 'dev-terminal',
    profile: 'developer',
    label: 'Terminal',
    description: 'Classic terminal: near-black canvas, cyan cursor, mono numbers.',
    defaultMode: 'dark',
    swatches: { accent: '#22d3ee', surface: '#05080d', sidebar: '#030508', ink: '#e2e8f0' }
  },
  {
    id: 'dev-vscode',
    profile: 'developer',
    label: 'VS Code',
    description: 'Editor chrome: charcoal panels, activity-blue accents.',
    defaultMode: 'dark',
    swatches: { accent: '#0078d4', surface: '#1e1e1e', sidebar: '#181818', ink: '#cccccc' }
  },
  {
    id: 'dev-github',
    profile: 'developer',
    label: 'GitHub Dim',
    description: 'Dimmed repo UI: cool gray surfaces, green commit signal.',
    defaultMode: 'dark',
    swatches: { accent: '#3fb950', surface: '#22272e', sidebar: '#1c2128', ink: '#adbac7' }
  },
  {
    id: 'dev-matrix',
    profile: 'developer',
    label: 'Matrix',
    description: 'Phosphor green on black — hacker-console energy.',
    defaultMode: 'dark',
    swatches: { accent: '#00ff66', surface: '#020805', sidebar: '#010403', ink: '#b6ffce' }
  },
  {
    id: 'dev-dracula',
    profile: 'developer',
    label: 'Dracula',
    description: 'Purple night IDE with pink highlights.',
    defaultMode: 'dark',
    swatches: { accent: '#bd93f9', surface: '#282a36', sidebar: '#21222c', ink: '#f8f8f2' }
  },

  // —— Designer ——
  {
    id: 'design-figma',
    profile: 'designer',
    label: 'Figma Light',
    description: 'Clean white canvas with violet tool accents.',
    defaultMode: 'light',
    swatches: { accent: '#7c3aed', surface: '#ffffff', sidebar: '#1e1e2e', ink: '#1a1a1a' }
  },
  {
    id: 'design-pastel',
    profile: 'designer',
    label: 'Pastel Studio',
    description: 'Soft blush surfaces and coral focus states.',
    defaultMode: 'light',
    swatches: { accent: '#e11d48', surface: '#faf6f3', sidebar: '#2a1f24', ink: '#1c1418' }
  },
  {
    id: 'design-noir',
    profile: 'designer',
    label: 'Creative Noir',
    description: 'Dark portfolio mood with rose highlights.',
    defaultMode: 'dark',
    swatches: { accent: '#fb7185', surface: '#121016', sidebar: '#0c0a0e', ink: '#f5ebe8' }
  },
  {
    id: 'design-gallery',
    profile: 'designer',
    label: 'Gallery',
    description: 'Museum white space, charcoal type, minimal chrome.',
    defaultMode: 'light',
    swatches: { accent: '#171717', surface: '#fafafa', sidebar: '#0a0a0a', ink: '#171717' }
  },
  {
    id: 'design-neon',
    profile: 'designer',
    label: 'Neon Board',
    description: 'Bold magenta on ink — moodboards and critique nights.',
    defaultMode: 'dark',
    swatches: { accent: '#f0abfc', surface: '#0f0a12', sidebar: '#08060a', ink: '#fce7f3' }
  },

  // —— Sales ——
  {
    id: 'sales-pipeline',
    profile: 'sales',
    label: 'Pipeline',
    description: 'Warm orange urgency for deals and follow-ups.',
    defaultMode: 'light',
    swatches: { accent: '#ea580c', surface: '#fffaf5', sidebar: '#1a120c', ink: '#1a1410' }
  },
  {
    id: 'sales-crm',
    profile: 'sales',
    label: 'CRM Blue',
    description: 'Classic CRM sky-blue hierarchy and clear metrics.',
    defaultMode: 'light',
    swatches: { accent: '#0284c7', surface: '#f5f9fc', sidebar: '#0c1929', ink: '#0f172a' }
  },
  {
    id: 'sales-closer',
    profile: 'sales',
    label: 'Closer',
    description: 'High-energy red for end-of-month push.',
    defaultMode: 'light',
    swatches: { accent: '#dc2626', surface: '#fff7f7', sidebar: '#1a0a0a', ink: '#1c1917' }
  },
  {
    id: 'sales-quota',
    profile: 'sales',
    label: 'Quota Green',
    description: 'Win-state green for hitting targets.',
    defaultMode: 'light',
    swatches: { accent: '#16a34a', surface: '#f4faf6', sidebar: '#0a1610', ink: '#14532d' }
  },
  {
    id: 'sales-hustle',
    profile: 'sales',
    label: 'Night Hustle',
    description: 'Dark desk mode with amber call-to-action glow.',
    defaultMode: 'dark',
    swatches: { accent: '#fbbf24', surface: '#120e0a', sidebar: '#0a0806', ink: '#fef3c7' }
  },

  // —— Admin ——
  {
    id: 'admin-ops',
    profile: 'admin',
    label: 'Ops Teal',
    description: 'Balanced teal ops desk for team and attendance.',
    defaultMode: 'system',
    swatches: { accent: '#0d9488', surface: '#f4f7fb', sidebar: '#0c1524', ink: '#0f172a' }
  },
  {
    id: 'admin-slate',
    profile: 'admin',
    label: 'Slate',
    description: 'Neutral slate tools — calm, structured, dense.',
    defaultMode: 'light',
    swatches: { accent: '#475569', surface: '#f8fafc', sidebar: '#0f172a', ink: '#0f172a' }
  },
  {
    id: 'admin-roster',
    profile: 'admin',
    label: 'Roster',
    description: 'People-ops blue for staffing and schedules.',
    defaultMode: 'light',
    swatches: { accent: '#2563eb', surface: '#f5f7ff', sidebar: '#0b1224', ink: '#1e293b' }
  },
  {
    id: 'admin-support',
    profile: 'admin',
    label: 'Support',
    description: 'Soft green for tickets and employee care queues.',
    defaultMode: 'light',
    swatches: { accent: '#059669', surface: '#f3faf6', sidebar: '#0b1612', ink: '#064e3b' }
  },
  {
    id: 'admin-control',
    profile: 'admin',
    label: 'Control Room',
    description: 'Dark ops console for late-day monitoring.',
    defaultMode: 'dark',
    swatches: { accent: '#38bdf8', surface: '#0a1018', sidebar: '#060a10', ink: '#e2e8f0' }
  },

  // —— Executive ——
  {
    id: 'exec-boardroom',
    profile: 'executive',
    label: 'Boardroom',
    description: 'Navy depth with gold signal for leadership reviews.',
    defaultMode: 'dark',
    swatches: { accent: '#d4af37', surface: '#07090f', sidebar: '#04060a', ink: '#f0ece2' }
  },
  {
    id: 'exec-platinum',
    profile: 'executive',
    label: 'Platinum',
    description: 'Cool silver-gray enterprise polish.',
    defaultMode: 'light',
    swatches: { accent: '#64748b', surface: '#f8f9fb', sidebar: '#111827', ink: '#0f172a' }
  },
  {
    id: 'exec-midnight',
    profile: 'executive',
    label: 'Midnight',
    description: 'Deep charcoal with ice-blue metrics.',
    defaultMode: 'dark',
    swatches: { accent: '#93c5fd', surface: '#090b10', sidebar: '#05070c', ink: '#e8eef8' }
  },
  {
    id: 'exec-investor',
    profile: 'executive',
    label: 'Investor',
    description: 'Black-tie dark with crisp white emphasis.',
    defaultMode: 'dark',
    swatches: { accent: '#f8fafc', surface: '#050505', sidebar: '#000000', ink: '#f1f5f9' }
  },
  {
    id: 'exec-summit',
    profile: 'executive',
    label: 'Summit',
    description: 'Burgundy authority with warm brass accents.',
    defaultMode: 'dark',
    swatches: { accent: '#c4a35a', surface: '#140a0e', sidebar: '#0a0508', ink: '#f5ebe0' }
  },

  // —— Accountant ——
  {
    id: 'acct-ledger',
    profile: 'accountant',
    label: 'Ledger',
    description: 'Emerald totals on ruled ledger paper.',
    defaultMode: 'light',
    swatches: { accent: '#047857', surface: '#f7f8f5', sidebar: '#111827', ink: '#111827' }
  },
  {
    id: 'acct-balance',
    profile: 'accountant',
    label: 'Balance Sheet',
    description: 'Cool gray finance desk with precise tabular feel.',
    defaultMode: 'light',
    swatches: { accent: '#0f766e', surface: '#f6f7f8', sidebar: '#1f2937', ink: '#111827' }
  },
  {
    id: 'acct-audit',
    profile: 'accountant',
    label: 'Audit',
    description: 'Navy audit packs — formal and high contrast.',
    defaultMode: 'light',
    swatches: { accent: '#1e3a5f', surface: '#f4f6f9', sidebar: '#0b1220', ink: '#0f172a' }
  },
  {
    id: 'acct-sheet',
    profile: 'accountant',
    label: 'Spreadsheet',
    description: 'Sheet-green header vibe for reconciliations.',
    defaultMode: 'light',
    swatches: { accent: '#15803d', surface: '#f3faf4', sidebar: '#14532d', ink: '#14532d' }
  },
  {
    id: 'acct-fiscal',
    profile: 'accountant',
    label: 'Fiscal Night',
    description: 'Dark close-of-books mode with mint accents.',
    defaultMode: 'dark',
    swatches: { accent: '#34d399', surface: '#0b100e', sidebar: '#070b09', ink: '#e7efe8' }
  },

  // —— Assembly / factory ——
  {
    id: 'asm-shopfloor',
    profile: 'assembly',
    label: 'Shop Floor',
    description: 'Safety yellow, large controls, high contrast.',
    defaultMode: 'light',
    swatches: { accent: '#ca8a04', surface: '#f4f4f0', sidebar: '#1c1917', ink: '#1c1917' }
  },
  {
    id: 'asm-safety',
    profile: 'assembly',
    label: 'Safety Orange',
    description: 'Hi-vis orange for alerts and station boards.',
    defaultMode: 'light',
    swatches: { accent: '#ea580c', surface: '#fff7ed', sidebar: '#1c1917', ink: '#1c1917' }
  },
  {
    id: 'asm-steel',
    profile: 'assembly',
    label: 'Industrial Steel',
    description: 'Cool steel grays for heavy industrial lines.',
    defaultMode: 'light',
    swatches: { accent: '#52525b', surface: '#f4f4f5', sidebar: '#18181b', ink: '#18181b' }
  },
  {
    id: 'asm-hivis',
    profile: 'assembly',
    label: 'Hi-Vis',
    description: 'Lime high-visibility for warehouse stations.',
    defaultMode: 'light',
    swatches: { accent: '#65a30d', surface: '#f7fee7', sidebar: '#1a2e05', ink: '#1a2e05' }
  },
  {
    id: 'asm-line',
    profile: 'assembly',
    label: 'Night Line',
    description: 'Dark production console with yellow signal lights.',
    defaultMode: 'dark',
    swatches: { accent: '#facc15', surface: '#121110', sidebar: '#0c0a09', ink: '#fafaf9' }
  }
];

/** @deprecated alias — prefer THEME_VARIANTS */
export const THEME_PACKS = THEME_VARIANTS;

export const UI_THEME_IDS: UiThemeId[] = THEME_VARIANTS.map((v) => v.id);
export const WORK_PROFILE_IDS: WorkProfileId[] = WORK_PROFILES.map((p) => p.id);

export function isUiThemeId(value: unknown): value is UiThemeId {
  return typeof value === 'string' && (UI_THEME_IDS as string[]).includes(value);
}

export function isWorkProfileId(value: unknown): value is WorkProfileId {
  return typeof value === 'string' && (WORK_PROFILE_IDS as string[]).includes(value);
}

export function getThemeVariant(id: UiThemeId | string | null | undefined): ThemeVariant {
  return THEME_VARIANTS.find((v) => v.id === id) || THEME_VARIANTS.find((v) => v.id === 'admin-ops')!;
}

/** Back-compat name used across UI */
export function getThemePack(id: UiThemeId | string | null | undefined): ThemeVariant & { shortLabel?: string } {
  const v = getThemeVariant(id);
  const profile = getWorkProfile(v.profile);
  return { ...v, shortLabel: profile.shortLabel };
}

export function getWorkProfile(id: WorkProfileId | string | null | undefined): WorkProfileMeta {
  return WORK_PROFILES.find((p) => p.id === id) || WORK_PROFILES.find((p) => p.id === 'admin')!;
}

export function variantsForProfile(profile: WorkProfileId | string | null | undefined): ThemeVariant[] {
  const p = isWorkProfileId(profile) ? profile : 'admin';
  return THEME_VARIANTS.filter((v) => v.profile === p);
}

export function defaultThemeForProfile(profile: WorkProfileId | string | null | undefined): UiThemeId {
  return getWorkProfile(profile).defaultTheme;
}

export function themeBelongsToProfile(themeId: unknown, profileId: unknown): boolean {
  if (!isUiThemeId(themeId) || !isWorkProfileId(profileId)) return false;
  return getThemeVariant(themeId).profile === profileId;
}

export function normalizeThemeForProfile(
  themeId: unknown,
  profileId: WorkProfileId
): UiThemeId {
  if (isUiThemeId(themeId) && getThemeVariant(themeId).profile === profileId) return themeId;
  return defaultThemeForProfile(profileId);
}

/** Migrate legacy flat theme ids (developer, admin, …) to a default variant. */
export function migrateLegacyThemeId(value: unknown): UiThemeId | null {
  if (isUiThemeId(value)) return value;
  if (!isWorkProfileId(value)) return null;
  return defaultThemeForProfile(value);
}

export function recommendedThemeForProfile(profile: WorkProfileId | string): UiThemeId {
  if (isWorkProfileId(profile)) return defaultThemeForProfile(profile);
  const key = String(profile || '').toLowerCase();
  if (key.includes('develop') || key.includes('engineer') || key.includes('coder')) return 'dev-terminal';
  if (key.includes('design') || key.includes('creative')) return 'design-figma';
  if (key.includes('sale') || key.includes('business')) return 'sales-pipeline';
  if (key.includes('account') || key.includes('finance')) return 'acct-ledger';
  if (key.includes('assembl') || key.includes('factor') || key.includes('shop')) return 'asm-shopfloor';
  if (key.includes('exec') || key.includes('owner') || key.includes('super')) return 'exec-boardroom';
  return 'admin-ops';
}

export function jobTitleForProfile(profile: WorkProfileId): string {
  return getWorkProfile(profile).jobTitle;
}

export function defaultUiThemeForAuthRole(role: 'admin' | 'employee' | string): UiThemeId {
  return role === 'admin' ? 'exec-boardroom' : 'admin-ops';
}

export function sidebarLabelForTheme(id: UiThemeId): string {
  const v = getThemeVariant(id);
  return getWorkProfile(v.profile).label;
}

/** Infer work profile from a theme id (or legacy profile id). */
export function profileFromThemeOrLegacy(value: unknown): WorkProfileId {
  if (isUiThemeId(value)) return getThemeVariant(value).profile;
  if (isWorkProfileId(value)) return value;
  return 'admin';
}
