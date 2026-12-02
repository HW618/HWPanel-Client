import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';

import {
  DEFAULT_NAV_TABS,
  DEFAULT_QUICK_ENTRIES,
  NAV_OPTIONAL_LIMIT,
  OPTIONAL_FEATURE_PAGE_IDS,
  QUICK_ENTRY_LIMIT,
  isOptionalFeaturePageId,
  type OptionalFeaturePageId,
} from '@/core/navigation/featurePages';

export type OverviewMode = 'single' | 'all';

export const OVERVIEW_MODULE_KEYS = [
  'host',
  'resources',
  'quick',
  'metrics',
  'processes',
  'alerts',
] as const;

export type OverviewModuleKey = (typeof OVERVIEW_MODULE_KEYS)[number];
export type OverviewModules = Record<OverviewModuleKey, boolean>;

export const DEFAULT_OVERVIEW_MODULES: OverviewModules = {
  alerts: true,
  host: true,
  metrics: true,
  processes: true,
  quick: true,
  resources: true,
};

const LAYOUT_KEY = 'hwpanel.prefs.layout';

interface PersistedLayoutPreferences {
  navTabs: OptionalFeaturePageId[];
  quickEntries: OptionalFeaturePageId[];
  overviewMode: OverviewMode;
  overviewModules: OverviewModules;
}

interface LayoutPreferencesStore extends PersistedLayoutPreferences {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setNavTabs: (tabs: readonly OptionalFeaturePageId[]) => void;
  setQuickEntries: (entries: readonly OptionalFeaturePageId[]) => void;
  setOverviewPreferences: (mode: OverviewMode, modules: OverviewModules) => void;
}

const DEFAULTS: PersistedLayoutPreferences = {
  navTabs: [...DEFAULT_NAV_TABS],
  overviewMode: 'single',
  overviewModules: { ...DEFAULT_OVERVIEW_MODULES },
  quickEntries: [...DEFAULT_QUICK_ENTRIES],
};

function uniqueOptionalIds(values: unknown): OptionalFeaturePageId[] {
  if (!Array.isArray(values)) {
    return [];
  }
  return Array.from(
    new Set(
      values.filter((value): value is OptionalFeaturePageId => isOptionalFeaturePageId(value)),
    ),
  );
}

function normalizeNavTabs(value: unknown): OptionalFeaturePageId[] {
  return uniqueOptionalIds(value)
    .filter((id) => OPTIONAL_FEATURE_PAGE_IDS.includes(id))
    .slice(0, NAV_OPTIONAL_LIMIT);
}

function normalizeQuickEntries(value: unknown): OptionalFeaturePageId[] {
  const entries = uniqueOptionalIds(value);
  return entries.length > 0 ? entries.slice(0, QUICK_ENTRY_LIMIT) : [...DEFAULT_QUICK_ENTRIES];
}

function normalizeMode(value: unknown): OverviewMode {
  return value === 'all' ? 'all' : 'single';
}

function normalizeModules(value: unknown): OverviewModules {
  const record =
    typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const modules = Object.fromEntries(
    OVERVIEW_MODULE_KEYS.map((key) => [
      key,
      typeof record[key] === 'boolean' ? record[key] : DEFAULT_OVERVIEW_MODULES[key],
    ]),
  ) as OverviewModules;
  return Object.values(modules).some(Boolean) ? modules : { ...DEFAULT_OVERVIEW_MODULES };
}

function parseStoredPreferences(raw: string | null): PersistedLayoutPreferences | null {
  if (raw == null) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    return {
      navTabs: normalizeNavTabs(record.navTabs),
      overviewMode: normalizeMode(record.overviewMode),
      overviewModules: normalizeModules(record.overviewModules),
      quickEntries: normalizeQuickEntries(record.quickEntries),
    };
  } catch {
    return null;
  }
}

function persist(preferences: PersistedLayoutPreferences): void {
  void Storage.setItem(LAYOUT_KEY, JSON.stringify(preferences));
}

function persistFrom(state: PersistedLayoutPreferences): void {
  persist({
    navTabs: [...state.navTabs],
    overviewMode: state.overviewMode,
    overviewModules: { ...state.overviewModules },
    quickEntries: [...state.quickEntries],
  });
}

export const useLayoutPreferencesStore = create<LayoutPreferencesStore>((set) => ({
  ...DEFAULTS,
  hydrated: false,
  hydrate: async () => {
    const stored = parseStoredPreferences(await Storage.getItem(LAYOUT_KEY));
    set({ hydrated: true, ...(stored ?? DEFAULTS) });
  },
  setNavTabs: (tabs) => {
    set((state) => {
      const navTabs = normalizeNavTabs(tabs);
      const next = { ...state, navTabs };
      persistFrom(next);
      return { navTabs };
    });
  },
  setOverviewPreferences: (overviewMode, overviewModules) => {
    set((state) => {
      const next: PersistedLayoutPreferences = {
        ...state,
        overviewMode: normalizeMode(overviewMode),
        overviewModules: normalizeModules(overviewModules),
      };
      persistFrom(next);
      return {
        overviewMode: next.overviewMode,
        overviewModules: next.overviewModules,
      };
    });
  },
  setQuickEntries: (entries) => {
    set((state) => {
      const quickEntries = normalizeQuickEntries(entries);
      const next = { ...state, quickEntries };
      persistFrom(next);
      return { quickEntries };
    });
  },
}));
