import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { visibleFeatureTabs } from '@/core/navigation/featurePages';
import { useLayoutPreferencesStore } from '@/core/preferences/layoutPreferences';
import {
  isPollInterval,
  POLL_INTERVALS,
  usePollingStore,
  type PollInterval,
} from '@/core/preferences/preferences';
import { layoutConfig, useAppTheme, useThemeStore, type ThemeMode } from '@/core/theme';
import { BottomSheet, Button, Card, StatusChip, textStyle } from '@/core/ui';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { GroupedListCard } from '../components/GroupedListCard';
import { RowGlyph } from '../components/RowGlyph';

const THEME_KEYS: Record<ThemeMode, 'dark' | 'light' | 'system'> = {
  dark: 'dark',
  light: 'light',
  system: 'system',
};

const POLL_KEYS = {
  '3000': 'settings.polling.option.3000',
  '5000': 'settings.polling.option.5000',
  '10000': 'settings.polling.option.10000',
  manual: 'settings.polling.option.manual',
} as const;

const POLL_CURRENT_KEYS = {
  '3000': 'settings.polling.current.3000',
  '5000': 'settings.polling.current.5000',
  '10000': 'settings.polling.current.10000',
  manual: 'settings.polling.current.manual',
} as const;

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Fixed settings tab: profile, overview/navigation preferences and appearance. */
export function SettingsScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const [sheet, setSheet] = useState<'polling' | 'theme' | null>(null);

  const { server, sessionQuery } = useServerSession(serverId);
  const mode = useThemeStore((state) => state.mode);
  const interval = usePollingStore((state) => state.interval);
  const navTabs = useLayoutPreferencesStore((state) => state.navTabs);
  const quickEntries = useLayoutPreferencesStore((state) => state.quickEntries);
  const overviewMode = useLayoutPreferencesStore((state) => state.overviewMode);
  const overviewModules = useLayoutPreferencesStore((state) => state.overviewModules);

  const online = server != null && sessionQuery.error == null;
  const version = Constants.expoConfig?.version ?? '';
  const glyph = (server?.name ?? '').trim().slice(0, 2).toUpperCase();
  const moduleCount = Object.values(overviewModules).filter(Boolean).length;

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + layoutConfig.tabBarHeight + theme.spacing['4'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="settings-scroll"
      >
        <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
          {t('settings.title')}
        </Text>

        <Card testID="settings-server-card">
          <View style={{ gap: theme.spacing['3'] }}>
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['3'] }}>
              <View
                style={{
                  alignItems: 'center',
                  backgroundColor: theme.color['brand.primary'],
                  borderRadius: theme.radius.md,
                  height: layoutConfig.touchTargetMin,
                  justifyContent: 'center',
                  width: layoutConfig.touchTargetMin,
                }}
              >
                <Text
                  style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.onBrand'] }}
                >
                  {glyph}
                </Text>
              </View>
              <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                <Text
                  numberOfLines={1}
                  style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
                >
                  {server?.name ?? t('settings.profile.noServer')}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ ...textStyle(theme, 'code'), color: theme.color['text.muted'] }}
                >
                  {server?.endpoint ?? t('settings.profile.endpointFallback')}
                </Text>
              </View>
              {server != null ? (
                <StatusChip
                  label={t(online ? 'settings.profile.online' : 'settings.profile.offline')}
                  tone={online ? 'success' : 'neutral'}
                />
              ) : null}
            </View>

            {server?.panelVersion != null && server.panelVersion.length > 0 ? (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
                {t('settings.profile.version', { version: server.panelVersion })}
              </Text>
            ) : null}

            <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  label={t('settings.profile.manage')}
                  onPress={() => router.push('/servers')}
                  testID="settings-manage-servers"
                  variant="secondary"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  label={t('settings.profile.add')}
                  onPress={() => router.push('/servers/connect')}
                  testID="settings-add-server"
                  variant="ghost"
                />
              </View>
            </View>
          </View>
        </Card>

        <GroupedListCard
          rows={[
            {
              glyph: 'overview',
              id: 'setting-default-view',
              onPress: () => router.push('/(tabs)/settings/overview'),
              subtitle: t('settings.overview.defaultViewSubtitle'),
              testID: 'settings-default-view',
              title: t('settings.overview.defaultView'),
              trailing: t(
                overviewMode === 'all'
                  ? 'settings.overview.mode.all'
                  : 'settings.overview.mode.single',
              ),
            },
            {
              glyph: 'navigation',
              id: 'setting-overview-modules',
              onPress: () => router.push('/(tabs)/settings/overview'),
              subtitle: t('settings.overview.displayContentSubtitle'),
              testID: 'settings-overview-modules',
              title: t('settings.overview.displayContent'),
              trailing: t('settings.overview.moduleCount', { count: moduleCount }),
            },
            {
              glyph: 'quick',
              id: 'setting-quick-entries',
              onPress: () => router.push('/(tabs)/settings/quick-entries'),
              subtitle: t('settings.overview.quickEntriesSubtitle'),
              testID: 'settings-quick-entries',
              title: t('settings.overview.quickEntries'),
              trailing: t('settings.overview.entryCount', { count: quickEntries.length }),
            },
          ]}
          testID="settings-overview-group"
          title={t('settings.sections.overview')}
        />

        <GroupedListCard
          rows={[
            {
              glyph: 'navigation',
              id: 'setting-navigation',
              onPress: () => router.push('/(tabs)/settings/nav'),
              subtitle: t('settings.navigation.subtitle'),
              testID: 'settings-bottom-navigation',
              title: t('settings.navigation.title'),
              trailing: t('settings.navigation.tabCount', {
                count: visibleFeatureTabs(navTabs).length,
              }),
            },
          ]}
          testID="settings-navigation-group"
          title={t('settings.sections.navigation')}
        />

        <GroupedListCard
          rows={[
            {
              glyph: 'appearance',
              id: 'setting-theme',
              onPress: () => setSheet('theme'),
              testID: 'settings-theme',
              title: t('settings.theme.title'),
              trailing: t(`settings.theme.current.${THEME_KEYS[mode]}`),
            },
            {
              glyph: 'polling',
              id: 'setting-polling',
              onPress: () => setSheet('polling'),
              testID: 'settings-polling',
              title: t('settings.polling.title'),
              trailing: t(POLL_CURRENT_KEYS[interval]),
            },
          ]}
          testID="settings-preferences"
          title={t('settings.sections.preferences')}
        />

        <GroupedListCard
          rows={[
            {
              glyph: 'security',
              id: 'info-storage',
              subtitle: t('settings.storage.subtitle'),
              title: t('settings.storage.title'),
            },
            {
              glyph: 'about',
              id: 'info-version',
              testID: 'settings-about',
              title: t('settings.about.title'),
              trailing: version.length > 0 ? t('settings.about.version', { version }) : undefined,
            },
          ]}
          testID="settings-security"
          title={t('settings.sections.security')}
        />
      </ScrollView>

      <BottomSheet
        onClose={() => setSheet(null)}
        testID="sheet-theme-picker"
        title={t('settings.theme.title')}
        visible={sheet === 'theme'}
      >
        <OptionList
          onSelect={(value) => {
            useThemeStore.getState().setMode(value as ThemeMode);
            setSheet(null);
          }}
          options={(['system', 'light', 'dark'] as const).map((value) => ({
            label: t(`settings.theme.${value}`),
            testID: `settings-theme-option-${value}`,
            value,
          }))}
          selected={mode}
        />
      </BottomSheet>

      <BottomSheet
        onClose={() => setSheet(null)}
        testID="sheet-polling-interval"
        title={t('settings.polling.title')}
        visible={sheet === 'polling'}
      >
        <OptionList
          onSelect={(value) => {
            const next: PollInterval =
              value === 'manual' ? 'manual' : (Number(value) as PollInterval);
            if (isPollInterval(next)) {
              usePollingStore.getState().setInterval(next);
            }
            setSheet(null);
          }}
          options={POLL_INTERVALS.map((value) => ({
            label: t(POLL_KEYS[value]),
            testID: `settings-polling-option-${value}`,
            value: String(value),
          }))}
          selected={String(interval)}
        />
      </BottomSheet>
    </View>
  );
}

interface OptionListProps {
  options: readonly { label: string; value: string; testID: string }[];
  selected: string;
  onSelect: (value: string) => void;
}

function OptionList({ options, selected, onSelect }: OptionListProps) {
  const theme = useAppTheme();

  return (
    <View style={{ gap: theme.spacing['1'], marginBottom: theme.spacing['2'] }}>
      {options.map((option) => {
        const active = option.value === selected;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            key={option.value}
            onPress={() => onSelect(option.value)}
            style={({ pressed }) => ({
              alignItems: 'center',
              backgroundColor: pressed ? theme.color['bg.surfaceSoft'] : 'transparent',
              borderRadius: theme.radius.md,
              flexDirection: 'row',
              gap: theme.spacing['3'],
              minHeight: layoutConfig.touchTargetMin,
              paddingHorizontal: theme.spacing['3'],
            })}
            testID={option.testID}
          >
            <Text
              style={{
                ...textStyle(theme, 'body'),
                color: active ? theme.color['brand.primary'] : theme.color['text.primary'],
                flex: 1,
              }}
            >
              {option.label}
            </Text>
            {active ? (
              <RowGlyph
                color={theme.color['brand.primary']}
                name="check"
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
