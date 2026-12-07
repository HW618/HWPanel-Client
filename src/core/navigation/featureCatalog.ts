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
  | 'toolbox.hub.diskClean'
  | 'toolbox.hub.diskCleanDesc'
  | 'features.items.ssh'
  | 'features.items.sshDesc'
  | 'toolbox.hub.fail2ban'
  | 'toolbox.hub.fail2banDesc'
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
  | 'diskClean'
  | 'ssh'
  | 'fail2ban'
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
        icon: 'toolbox',
        id: 'toolbox',
        titleKey: 'features.items.toolbox',
      },
      {
        descriptionKey: 'toolbox.hub.diskCleanDesc',
        icon: 'toolbox',
        id: 'diskClean',
        titleKey: 'toolbox.hub.diskClean',
      },
      {
        descriptionKey: 'features.items.sshDesc',
        icon: 'settings',
        id: 'ssh',
        titleKey: 'features.items.ssh',
      },
      {
        descriptionKey: 'toolbox.hub.fail2banDesc',
        icon: 'shield',
        id: 'fail2ban',
        titleKey: 'toolbox.hub.fail2ban',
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
