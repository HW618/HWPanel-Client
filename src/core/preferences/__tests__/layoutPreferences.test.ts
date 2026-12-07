// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import Storage from 'expo-sqlite/kv-store';

import {
  DEFAULT_NAV_TABS,
  DEFAULT_QUICK_ENTRIES,
  visibleFeatureTabs,
} from '@/core/navigation/featurePages';

import {
  DEFAULT_OVERVIEW_MODULES,
  useLayoutPreferencesStore,
  type OverviewModules,
} from '../layoutPreferences';

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn() },
}));

const storage = Storage as unknown as { getItem: jest.Mock; setItem: jest.Mock };

beforeEach(() => {
  storage.getItem.mockReset();
  storage.setItem.mockReset();
  useLayoutPreferencesStore.setState({
    hydrated: false,
    navTabs: [...DEFAULT_NAV_TABS],
    overviewMode: 'single',
    overviewModules: { ...DEFAULT_OVERVIEW_MODULES },
    quickEntries: [...DEFAULT_QUICK_ENTRIES],
  });
});

describe('layout preferences', () => {
  it('always includes the fixed overview and settings tabs', () => {
    expect(visibleFeatureTabs(['website']).map((page) => page.id)).toEqual([
      'overview',
      'website',
      'settings',
    ]);
    expect(visibleFeatureTabs([]).map((page) => page.id)).toEqual(['overview', 'settings']);
  });

  it('hydrates valid preferences from storage', async () => {
    storage.getItem.mockResolvedValueOnce(
      JSON.stringify({
        navTabs: ['website', 'containers', 'containers', 'invalid'],
        overviewMode: 'all',
        overviewModules: { ...DEFAULT_OVERVIEW_MODULES, processes: false },
        quickEntries: ['website', 'invalid', 'website'],
      }),
    );

    await useLayoutPreferencesStore.getState().hydrate();

    expect(useLayoutPreferencesStore.getState()).toMatchObject({
      hydrated: true,
      navTabs: ['website', 'containers'],
      overviewMode: 'all',
      overviewModules: { ...DEFAULT_OVERVIEW_MODULES, processes: false },
      quickEntries: ['website'],
    });
  });

  it('falls back safely when stored JSON is corrupt', async () => {
    storage.getItem.mockResolvedValueOnce('{not json');

    await useLayoutPreferencesStore.getState().hydrate();

    expect(useLayoutPreferencesStore.getState()).toMatchObject({
      hydrated: true,
      navTabs: [...DEFAULT_NAV_TABS],
      overviewMode: 'single',
      overviewModules: DEFAULT_OVERVIEW_MODULES,
      quickEntries: [...DEFAULT_QUICK_ENTRIES],
    });
  });

  it('caps optional tabs at three and persists the normalized list', () => {
    useLayoutPreferencesStore
      .getState()
      .setNavTabs(['containers', 'apps', 'tasks', 'website', 'containers']);

    expect(useLayoutPreferencesStore.getState().navTabs).toEqual(['containers', 'apps', 'tasks']);
    expect(storage.setItem).toHaveBeenCalledWith(
      'hwpanel.prefs.layout',
      expect.stringContaining('"navTabs":["containers","apps","tasks"]'),
    );
  });

  it('caps quick entries at four', () => {
    useLayoutPreferencesStore
      .getState()
      .setQuickEntries(['containers', 'apps', 'tasks', 'website', 'logs']);

    expect(useLayoutPreferencesStore.getState().quickEntries).toEqual([
      'containers',
      'apps',
      'tasks',
      'website',
    ]);
  });

  it('keeps at least one quick entry and one overview module', () => {
    useLayoutPreferencesStore.getState().setQuickEntries([]);
    expect(useLayoutPreferencesStore.getState().quickEntries).toEqual([...DEFAULT_QUICK_ENTRIES]);

    const hidden = Object.fromEntries(
      Object.keys(DEFAULT_OVERVIEW_MODULES).map((key) => [key, false]),
    ) as unknown as OverviewModules;
    useLayoutPreferencesStore.getState().setOverviewPreferences('single', hidden);
    expect(useLayoutPreferencesStore.getState().overviewModules).toEqual(DEFAULT_OVERVIEW_MODULES);
  });
});
