import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';

import type { ThemeMode } from './theme';

const THEME_KEY = 'hwpanel.prefs.themeMode';

function isMode(value: unknown): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

interface ThemeStore {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  /** Loads the saved preference once at app start (T12). */
  hydrate: () => Promise<void>;
}

export const useThemeStore = create<ThemeStore>((set) => ({
  mode: 'system',
  hydrate: async () => {
    try {
      const raw = await Storage.getItem(THEME_KEY);
      if (raw == null) {
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (isMode(parsed)) {
        set({ mode: parsed });
      }
    } catch {
      // A broken preference falls back to the system default.
    }
  },
  setMode: (mode) => {
    set({ mode });
    void Storage.setItem(THEME_KEY, JSON.stringify(mode));
  },
}));
