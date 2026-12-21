import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import {
  DEFAULT_OVERVIEW_MODULES,
  OVERVIEW_MODULE_KEYS,
  useLayoutPreferencesStore,
  type OverviewMode,
  type OverviewModuleKey,
  type OverviewModules,
} from '@/core/preferences/layoutPreferences';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Button, Card, SegmentedControl, Switch, textStyle } from '@/core/ui';

import { SettingsPageHeader } from '../components/SettingsPageHeader';

const MODULE_COPY = {
  alerts: {
    description: 'settings.overviewPage.modulesList.alertsDescription',
    title: 'settings.overviewPage.modulesList.alerts',
  },
  host: {
    description: 'settings.overviewPage.modulesList.hostDescription',
    title: 'settings.overviewPage.modulesList.host',
  },
  metrics: {
    description: 'settings.overviewPage.modulesList.metricsDescription',
    title: 'settings.overviewPage.modulesList.metrics',
  },
  processes: {
    description: 'settings.overviewPage.modulesList.processesDescription',
    title: 'settings.overviewPage.modulesList.processes',
  },
  quick: {
    description: 'settings.overviewPage.modulesList.quickDescription',
    title: 'settings.overviewPage.modulesList.quick',
  },
  resources: {
    description: 'settings.overviewPage.modulesList.resourcesDescription',
    title: 'settings.overviewPage.modulesList.resources',
  },
} as const satisfies Record<OverviewModuleKey, { description: string; title: string }>;

export function OverviewSettingsScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const savedMode = useLayoutPreferencesStore((state) => state.overviewMode);
  const savedModules = useLayoutPreferencesStore((state) => state.overviewModules);
  const setOverviewPreferences = useLayoutPreferencesStore((state) => state.setOverviewPreferences);
  const [mode, setMode] = useState<OverviewMode>(savedMode);
  const [modules, setModules] = useState<OverviewModules>({ ...savedModules });

  useFocusEffect(
    useCallback(() => {
      setMode(savedMode);
      setModules({ ...savedModules });
    }, [savedMode, savedModules]),
  );

  const hasModule = Object.values(modules).some(Boolean);

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + layoutConfig.touchTargetMin + theme.spacing['6'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="overview-settings-scroll"
      >
        <SettingsPageHeader
          title={t('settings.overviewPage.title')}
          testID="overview-settings-title"
        />

        <Card testID="overview-settings-notice">
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('settings.overviewPage.notice')}
          </Text>
        </Card>

        <Card testID="overview-default-view">
          <Text
            style={{
              ...textStyle(theme, 'sectionTitle'),
              color: theme.color['text.primary'],
              marginBottom: theme.spacing['3'],
            }}
          >
            {t('settings.overviewPage.defaultView')}
          </Text>
          <SegmentedControl
            onChange={(value) => setMode(value === 'all' ? 'all' : 'single')}
            options={[
              { label: t('settings.overviewPage.single'), value: 'single' },
              { label: t('settings.overviewPage.all'), value: 'all' },
            ]}
            testID="overview-view-mode"
            value={mode}
          />
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['text.muted'],
              marginTop: theme.spacing['3'],
            }}
          >
            {t(
              mode === 'all' ? 'settings.overviewPage.allHelp' : 'settings.overviewPage.singleHelp',
            )}
          </Text>
        </Card>

        <Card padded={false} testID="overview-module-settings">
          <Text
            style={{
              ...textStyle(theme, 'sectionTitle'),
              color: theme.color['text.primary'],
              paddingHorizontal: theme.spacing.cardPadding,
              paddingTop: theme.spacing['3'],
            }}
          >
            {t('settings.overviewPage.modules')}
          </Text>
          {OVERVIEW_MODULE_KEYS.map((key, index) => (
            <View
              key={key}
              style={{
                alignItems: 'center',
                borderTopColor: theme.color['border.hairline'],
                borderTopWidth: index === 0 ? 0 : theme.borderWidth.hairline,
                flexDirection: 'row',
                gap: theme.spacing['3'],
                minHeight: theme.spacing['8'] + theme.spacing['5'],
                paddingHorizontal: theme.spacing.cardPadding,
                paddingVertical: theme.spacing['2'],
              }}
            >
              <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                <Text
                  style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'] }}
                >
                  {t(MODULE_COPY[key].title)}
                </Text>
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {t(MODULE_COPY[key].description)}
                </Text>
              </View>
              <Switch
                accessibilityLabel={t(MODULE_COPY[key].title)}
                onValueChange={(value) => setModules((current) => ({ ...current, [key]: value }))}
                testID={`overview-module-${key}`}
                value={modules[key]}
              />
            </View>
          ))}
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: hasModule ? theme.color['text.subtle'] : theme.color['status.dangerText'],
              paddingBottom: theme.spacing['3'],
              paddingHorizontal: theme.spacing.cardPadding,
              paddingTop: theme.spacing['2'],
            }}
          >
            {hasModule ? t('settings.overviewPage.modules') : t('settings.overviewPage.minModule')}
          </Text>
        </Card>

        <Card padded={false} testID="overview-all-panel-settings">
          <Text
            style={{
              ...textStyle(theme, 'sectionTitle'),
              color: theme.color['text.primary'],
              paddingHorizontal: theme.spacing.cardPadding,
              paddingTop: theme.spacing['3'],
            }}
          >
            {t('settings.overviewPage.allPanel')}
          </Text>
          <FixedModuleRow
            description={t('settings.overviewPage.allPanelResourcesDescription')}
            title={t('settings.overviewPage.allPanelResources')}
          />
          <FixedModuleRow
            description={t('settings.overviewPage.sortingDescription')}
            title={t('settings.overviewPage.sorting')}
          />
        </Card>
      </ScrollView>

      <View
        style={{
          backgroundColor: theme.color['bg.canvas'],
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          flexDirection: 'row',
          gap: theme.spacing['2'],
          paddingBottom: insets.bottom + theme.spacing['3'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: theme.spacing['3'],
        }}
      >
        <View style={{ flex: 1 }}>
          <Button
            fullWidth
            label={t('settings.overviewPage.reset')}
            onPress={() => {
              setMode('single');
              setModules({ ...DEFAULT_OVERVIEW_MODULES });
            }}
            testID="overview-settings-reset"
            variant="secondary"
          />
        </View>
        <View style={{ flex: 1.4 }}>
          <Button
            disabled={!hasModule}
            fullWidth
            label={t('settings.overviewPage.save')}
            onPress={() => {
              if (!hasModule) {
                return;
              }
              setOverviewPreferences(mode, modules);
              router.navigate('/(tabs)/overview');
            }}
            testID="overview-settings-save"
          />
        </View>
      </View>
    </View>
  );
}

function FixedModuleRow({ title, description }: { title: string; description: string }) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  return (
    <View
      style={{
        alignItems: 'center',
        borderTopColor: theme.color['border.hairline'],
        borderTopWidth: theme.borderWidth.hairline,
        flexDirection: 'row',
        gap: theme.spacing['3'],
        minHeight: theme.spacing['8'] + theme.spacing['5'],
        paddingHorizontal: theme.spacing.cardPadding,
        paddingVertical: theme.spacing['2'],
      }}
    >
      <View style={{ flex: 1, gap: theme.spacing['1'] }}>
        <Text style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'] }}>
          {title}
        </Text>
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {description}
        </Text>
      </View>
      <Text style={{ ...textStyle(theme, 'badge'), color: theme.color['text.subtle'] }}>
        {t('settings.navigation.fixedBadge')}
      </Text>
    </View>
  );
}
