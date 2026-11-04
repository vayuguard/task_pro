import { useEffect } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useTheme } from '../../context/ThemeContext';

/** Syncs server-side uiTheme / themeMode onto ThemeContext after login and refresh. */
export function ThemeSessionHydrator() {
  const { session } = useAuth();
  const { hydrateFromSession } = useTheme();

  useEffect(() => {
    if (!session) return;
    hydrateFromSession({
      uiTheme: session.uiTheme,
      themeMode: session.themeMode,
      role: session.role
    });
  }, [session?.userId, session?.uiTheme, session?.themeMode, session?.role, hydrateFromSession]);

  return null;
}
