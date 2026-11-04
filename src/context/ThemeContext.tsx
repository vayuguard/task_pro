import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  defaultUiThemeForAuthRole,
  getThemePack,
  isUiThemeId,
  type UiThemeId
} from '../theme/packs';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: 'light' | 'dark';
  uiTheme: UiThemeId;
  setMode: (mode: ThemeMode) => void;
  setUiTheme: (theme: UiThemeId) => void;
  /** Apply theme fields from the authenticated session (server wins). */
  hydrateFromSession: (opts: {
    uiTheme?: string | null;
    themeMode?: string | null;
    role?: string | null;
  }) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const MODE_KEY = 'taskpro_theme';
const UI_THEME_KEY = 'vayudesk_ui_theme';

function systemPrefersDark() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

function readStoredMode(): ThemeMode {
  try {
    const raw = localStorage.getItem(MODE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    /* storage unavailable */
  }
  return 'system';
}

function readStoredUiTheme(): UiThemeId {
  try {
    const raw = localStorage.getItem(UI_THEME_KEY);
    if (isUiThemeId(raw)) return raw;
  } catch {
    /* storage unavailable */
  }
  return 'admin';
}

function applyDom(uiTheme: UiThemeId, resolved: 'light' | 'dark') {
  const root = document.documentElement;
  root.dataset.uiTheme = uiTheme;
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(readStoredMode);
  const [uiTheme, setUiThemeState] = useState<UiThemeId>(readStoredUiTheme);
  const [systemDark, setSystemDark] = useState(() => systemPrefersDark());

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolved: 'light' | 'dark' = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;

  useEffect(() => {
    applyDom(uiTheme, resolved);
  }, [uiTheme, resolved]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const setUiTheme = useCallback((next: UiThemeId) => {
    setUiThemeState(next);
    try {
      localStorage.setItem(UI_THEME_KEY, next);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const hydrateFromSession = useCallback(
    (opts: { uiTheme?: string | null; themeMode?: string | null; role?: string | null }) => {
      const nextTheme = isUiThemeId(opts.uiTheme)
        ? opts.uiTheme
        : defaultUiThemeForAuthRole(opts.role || 'employee');
      setUiThemeState(nextTheme);
      try {
        localStorage.setItem(UI_THEME_KEY, nextTheme);
      } catch {
        /* ignore */
      }

      if (opts.themeMode === 'light' || opts.themeMode === 'dark' || opts.themeMode === 'system') {
        setModeState(opts.themeMode);
        try {
          localStorage.setItem(MODE_KEY, opts.themeMode);
        } catch {
          /* ignore */
        }
      } else {
        // First login with a pack: gently prefer the pack's default mode only if still on system
        const pack = getThemePack(nextTheme);
        if (pack.defaultMode !== 'system' && readStoredMode() === 'system') {
          // leave system — user can flip; don't force
        }
      }
    },
    []
  );

  const toggle = useCallback(() => {
    setMode(resolved === 'dark' ? 'light' : 'dark');
  }, [resolved, setMode]);

  const value = useMemo(
    () => ({ mode, resolved, uiTheme, setMode, setUiTheme, hydrateFromSession, toggle }),
    [mode, resolved, uiTheme, setMode, setUiTheme, hydrateFromSession, toggle]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme requires ThemeProvider');
  return ctx;
}
