import type { TabIconName } from '@/core/ui/icons/TabIcon';

export type FixedFeaturePageId = 'overview' | 'settings';
export type OptionalFeaturePageId =
  'containers' | 'apps' | 'tasks' | 'website' | 'logs' | 'toolbox' | 'ai';
export type FeaturePageId = FixedFeaturePageId | OptionalFeaturePageId;

export interface FeaturePageDefinition {
  id: FeaturePageId;
  routeName: FeaturePageId;
  rootPath: string;
  labelKey:
    | 'tabs.overview'
    | 'tabs.containers'
    | 'tabs.apps'
    | 'tabs.tasks'
    | 'tabs.website'
    | 'tabs.logs'
    | 'tabs.toolbox'
    | 'tabs.ai'
    | 'tabs.settings';
  descriptionKey:
    | 'settings.navigation.pages.overview'
    | 'settings.navigation.pages.containers'
    | 'settings.navigation.pages.apps'
    | 'settings.navigation.pages.tasks'
    | 'settings.navigation.pages.website'
    | 'settings.navigation.pages.logs'
    | 'settings.navigation.pages.toolbox'
    | 'settings.navigation.pages.ai'
    | 'settings.navigation.pages.settings';
  icon: TabIconName;
  fixed: boolean;
}

/** The single source for feature roots, tab labels and configurable entries. */
export const FEATURE_PAGES: readonly FeaturePageDefinition[] = [
  {
    descriptionKey: 'settings.navigation.pages.overview',
    fixed: true,
    icon: 'overview',
    id: 'overview',
    labelKey: 'tabs.overview',
    rootPath: '/(tabs)/overview',
    routeName: 'overview',
  },
  {
    descriptionKey: 'settings.navigation.pages.containers',
    fixed: false,
    icon: 'containers',
    id: 'containers',
    labelKey: 'tabs.containers',
    rootPath: '/(tabs)/containers',
    routeName: 'containers',
  },
  {
    descriptionKey: 'settings.navigation.pages.apps',
    fixed: false,
    icon: 'apps',
    id: 'apps',
    labelKey: 'tabs.apps',
    rootPath: '/(tabs)/apps',
    routeName: 'apps',
  },
  {
    descriptionKey: 'settings.navigation.pages.tasks',
    fixed: false,
    icon: 'tasks',
    id: 'tasks',
    labelKey: 'tabs.tasks',
    rootPath: '/(tabs)/tasks',
    routeName: 'tasks',
  },
  {
    descriptionKey: 'settings.navigation.pages.website',
    fixed: false,
    icon: 'website',
    id: 'website',
    labelKey: 'tabs.website',
    rootPath: '/(tabs)/website',
    routeName: 'website',
  },
  {
    descriptionKey: 'settings.navigation.pages.logs',
    fixed: false,
    icon: 'logs',
    id: 'logs',
    labelKey: 'tabs.logs',
    rootPath: '/(tabs)/logs',
    routeName: 'logs',
  },
  {
    descriptionKey: 'settings.navigation.pages.toolbox',
    fixed: false,
    icon: 'toolbox',
    id: 'toolbox',
    labelKey: 'tabs.toolbox',
    rootPath: '/(tabs)/toolbox',
    routeName: 'toolbox',
  },
  {
    descriptionKey: 'settings.navigation.pages.ai',
    fixed: false,
    icon: 'ai',
    id: 'ai',
    labelKey: 'tabs.ai',
    rootPath: '/(tabs)/ai',
    routeName: 'ai',
  },
  {
    descriptionKey: 'settings.navigation.pages.settings',
    fixed: true,
    icon: 'settings',
    id: 'settings',
    labelKey: 'tabs.settings',
    rootPath: '/(tabs)/settings',
    routeName: 'settings',
  },
] as const;

export const OPTIONAL_FEATURE_PAGES = FEATURE_PAGES.filter(
  (page): page is FeaturePageDefinition & { id: OptionalFeaturePageId } => !page.fixed,
);

export const OPTIONAL_FEATURE_PAGE_IDS: readonly OptionalFeaturePageId[] =
  OPTIONAL_FEATURE_PAGES.map((page) => page.id);

export const DEFAULT_NAV_TABS: readonly OptionalFeaturePageId[] = ['containers', 'apps', 'tasks'];
export const DEFAULT_QUICK_ENTRIES: readonly OptionalFeaturePageId[] = [
  'website',
  'logs',
  'tasks',
  'toolbox',
];

/** The fixed overview/settings tabs plus at most three optional pages. */
export const NAV_OPTIONAL_LIMIT = 3;
/** Overview keeps all quick entries on one row. */
export const QUICK_ENTRY_LIMIT = 4;

export const TAB_ROOT_PATHS: ReadonlySet<string> = new Set(
  FEATURE_PAGES.map((page) => page.rootPath.replace('/(tabs)', '')),
);

export function isFeaturePageId(value: unknown): value is FeaturePageId {
  return FEATURE_PAGES.some((page) => page.id === value);
}

export function isOptionalFeaturePageId(value: unknown): value is OptionalFeaturePageId {
  return OPTIONAL_FEATURE_PAGE_IDS.some((id) => id === value);
}

export function featurePageOf(id: FeaturePageId): FeaturePageDefinition {
  return FEATURE_PAGES.find((page) => page.id === id)!;
}

export function visibleFeatureTabs(
  navTabs: readonly OptionalFeaturePageId[],
): readonly FeaturePageDefinition[] {
  return FEATURE_PAGES.filter(
    (page) => page.fixed || navTabs.includes(page.id as OptionalFeaturePageId),
  );
}

export function configuredQuickEntries(
  quickEntries: readonly OptionalFeaturePageId[],
): readonly FeaturePageDefinition[] {
  return OPTIONAL_FEATURE_PAGES.filter((page) => quickEntries.includes(page.id)).slice(
    0,
    QUICK_ENTRY_LIMIT,
  );
}
