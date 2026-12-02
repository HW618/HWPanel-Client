import {
  DEFAULT_QUICK_ENTRIES,
  OPTIONAL_FEATURE_PAGES,
  configuredQuickEntries,
} from '../featurePages';

describe('feature page registry', () => {
  it('keeps the requested four overview shortcuts as the default', () => {
    expect(DEFAULT_QUICK_ENTRIES).toEqual(['website', 'logs', 'tasks', 'toolbox']);
    expect(configuredQuickEntries(DEFAULT_QUICK_ENTRIES).map((page) => page.id)).toEqual([
      'tasks',
      'website',
      'logs',
      'toolbox',
    ]);
  });

  it('exposes every feature as a flat catalog entry without milestone grouping', () => {
    expect(OPTIONAL_FEATURE_PAGES.map((page) => page.id)).toEqual([
      'containers',
      'apps',
      'tasks',
      'website',
      'logs',
      'toolbox',
      'ai',
    ]);
    expect(OPTIONAL_FEATURE_PAGES.every((page) => !('milestone' in page))).toBe(true);
  });
});
