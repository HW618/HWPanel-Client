import { create } from 'zustand';

import type { ThemeMode } from './theme';

interface ThemeStore {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

/**
 * In-memory preference for T02. TODO(T12): persist alongside the other
 * appearance settings once the local preferences store lands.
 */
export const useThemeStore = create<ThemeStore>((set) => ({
  mode: 'system',
  setMode: (mode) => set({ mode }),
}));
