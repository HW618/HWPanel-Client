import { Tabs } from 'expo-router';

import { useTranslation } from '@/core/i18n';
import { AppTabBar } from '@/core/ui';

/**
 * Every registered feature page owns a nested Stack. AppTabBar decides which
 * roots are visible from the persisted navigation preference.
 */
export default function TabsLayout() {
  const { t } = useTranslation();

  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <AppTabBar {...props} />}>
      <Tabs.Screen name="overview" options={{ title: t('tabs.overview') }} />
      <Tabs.Screen name="containers" options={{ title: t('tabs.containers') }} />
      <Tabs.Screen name="apps" options={{ title: t('tabs.apps') }} />
      <Tabs.Screen name="tasks" options={{ title: t('tabs.tasks') }} />
      <Tabs.Screen name="website" options={{ title: t('tabs.website') }} />
      <Tabs.Screen name="logs" options={{ title: t('tabs.logs') }} />
      <Tabs.Screen name="toolbox" options={{ title: t('tabs.toolbox') }} />
      <Tabs.Screen name="ai" options={{ title: t('tabs.ai') }} />
      <Tabs.Screen name="features" options={{ href: null }} />
      <Tabs.Screen name="settings" options={{ title: t('tabs.settings') }} />
    </Tabs>
  );
}
