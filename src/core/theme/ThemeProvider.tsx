import { createContext, useContext, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useThemeStore } from './store';
import { themes, type Theme } from './theme';

const ThemeContext = createContext<Theme | null>(null);

interface ThemeProviderProps {
  children: ReactNode;
}

/**
 * Resolves the stored preference (system / light / dark) to a concrete theme.
 * An explicit preference wins over the OS scheme; system mode follows it.
 */
export function ThemeProvider({ children }: ThemeProviderProps) {
  const preference = useThemeStore((state) => state.mode);
  const systemScheme = useColorScheme();
  const mode = preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  return <ThemeContext.Provider value={themes[mode]}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) {
    throw new Error('useAppTheme must be used within a ThemeProvider');
  }
  return theme;
}
