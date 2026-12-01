import type { TabIconName } from '@/core/ui/icons/TabIcon';

/** Only copy that exists for this directory; `i18n.test` checks every key. */
export type FeatureCatalogKey =
  | 'tabs.website'
  | 'tabs.logs'
  | 'tabs.tasks'
  | 'tabs.containers'
  | 'tabs.apps'
  | 'features.base'
  | 'features.phase2'
  | 'features.items.websiteDesc'
  | 'features.items.logsDesc'
  | 'features.items.tasksDesc'
  | 'features.items.containersDesc'
  | 'features.items.appsDesc'
  | 'features.items.toolbox'
  | 'features.items.toolboxDesc'
  | 'features.items.ssh'
  | 'features.items.sshDesc'
  | 'features.items.ai'
  | 'features.items.aiDesc';

/**
 * Published feature directory (roadmap R10). Data only: the screen owns the
 * routes. Every entry here must point at a route that is already published in
 * `src/core/scope/policy.json`.
 */
export type FeatureCatalogId =
  | 'website'
  | 'logs'
  | 'tasks'
  | 'containers'
  | 'apps'
  | 'toolbox'
  | 'ssh'
  | 'ai';

export interface FeatureCatalogItem {
  id: FeatureCatalogId;
  titleKey: FeatureCatalogKey;
  descriptionKey: FeatureCatalogKey;
  icon: TabIconName;
}

export interface FeatureCatalogSection {
  id: 'base' | 'phase2';
  titleKey: FeatureCatalogKey;
  items: readonly FeatureCatalogItem[];
}

export const FEATURE_CATALOG: readonly FeatureCatalogSection[] = [
  {
    id: 'base',
    items: [
      {
        descriptionKey: 'features.items.websiteDesc',
        icon: 'website',
        id: 'website',
        titleKey: 'tabs.website',
      },
      {
        descriptionKey: 'features.items.logsDesc',
        icon: 'logs',
        id: 'logs',
        titleKey: 'tabs.logs',
      },
      {
        descriptionKey: 'features.items.tasksDesc',
        icon: 'tasks',
        id: 'tasks',
        titleKey: 'tabs.tasks',
      },
      {
        descriptionKey: 'features.items.containersDesc',
        icon: 'containers',
        id: 'containers',
        titleKey: 'tabs.containers',
      },
      {
        descriptionKey: 'features.items.appsDesc',
        icon: 'apps',
        id: 'apps',
        titleKey: 'tabs.apps',
      },
    ],
    titleKey: 'features.base',
  },
  {
    id: 'phase2',
    items: [
      {
        descriptionKey: 'features.items.toolboxDesc',
        icon: 'tasks',
        id: 'toolbox',
        titleKey: 'features.items.toolbox',
      },
      {
        descriptionKey: 'features.items.sshDesc',
        icon: 'settings',
        id: 'ssh',
        titleKey: 'features.items.ssh',
      },
      {
        descriptionKey: 'features.items.aiDesc',
        icon: 'overview',
        id: 'ai',
        titleKey: 'features.items.ai',
      },
    ],
    titleKey: 'features.phase2',
  },
];
