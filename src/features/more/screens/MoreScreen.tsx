import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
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
import { useWebsites } from '@/features/websites/hooks/useWebsites';

import { GroupedListCard } from '../components/GroupedListCard';
import { RowGlyph } from '../components/RowGlyph';

const THEME_KEYS: Record<ThemeMode, 'dark' | 'light' | 'system'> = {
  dark: 'dark',
  light: 'light',
  system: 'system',
};

const POLL_KEYS = {
  '3000': 'more.polling.option.3000',
  '5000': 'more.polling.option.5000',
  '10000': 'more.polling.option.10000',
  manual: 'more.polling.option.manual',
} as const;

const POLL_CURRENT_KEYS = {
  '3000': 'more.polling.current.3000',
  '5000': 'more.polling.current.5000',
  '10000': 'more.polling.current.10000',
  manual: 'more.polling.current.manual',
} as const;

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** 09a — current panel, module entry, appearance/polling and security info. */
export function MoreScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const [focused, setFocused] = useState(true);
  const [sheet, setSheet] = useState<'polling' | 'theme' | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const { server, sessionQuery } = useServerSession(serverId);
  const { list: sites } = useWebsites(serverId, focused);
  const mode = useThemeStore((state) => state.mode);
  const interval = usePollingStore((state) => state.interval);

  const online = server != null && sessionQuery.error == null;
  const sslWarnings = sites.filter(
    (site) => site.sslDaysLeft != null && site.sslDaysLeft <= 30,
  ).length;
  const version = Constants.expoConfig?.version ?? '';
  const glyph = (server?.name ?? '').trim().slice(0, 2).toUpperCase();

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + layoutConfig.tabBarHeight + theme.spacing['4'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="more-scroll"
      >
        <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
          {t('more.title')}
        </Text>

        <Card testID="more-server-card">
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
                  {server?.name ?? t('more.profile.noServer')}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ ...textStyle(theme, 'code'), color: theme.color['text.muted'] }}
                >
                  {server?.endpoint ?? t('more.profile.endpointFallback')}
                </Text>
              </View>
              {server != null ? (
                <StatusChip
                  label={t(online ? 'more.profile.online' : 'more.profile.offline')}
                  tone={online ? 'success' : 'neutral'}
                />
              ) : null}
            </View>

            {server?.panelVersion != null && server.panelVersion.length > 0 ? (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
                {t('more.profile.version', { version: server.panelVersion })}
              </Text>
            ) : null}

            <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  label={t('more.profile.manage')}
                  onPress={() => router.push('/servers')}
                  testID="more-manage-servers"
                  variant="secondary"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  label={t('more.profile.add')}
                  onPress={() => router.push('/servers/connect')}
                  testID="more-add-server"
                  variant="ghost"
                />
              </View>
            </View>
          </View>
        </Card>

        <GroupedListCard
          rows={[
            {
              glyph: 'websites',
              id: 'entry-websites',
              onPress: () =>
                router.push({ pathname: '/(tabs)/more/websites', params: { serverId } }),
              subtitle: t('more.entry.websitesSubtitle'),
              testID: 'more-entry-websites',
              title: t('more.entry.websitesTitle'),
              trailing:
                sites.length === 0
                  ? undefined
                  : sslWarnings > 0
                    ? t('more.entry.websitesBadge', { count: sites.length, warnings: sslWarnings })
                    : t('more.entry.websitesBadgeNoWarnings', { count: sites.length }),
            },
          ]}
          testID="more-modules"
          title={t('more.sections.modules')}
        />

        <GroupedListCard
          rows={[
            {
              glyph: 'appearance',
              id: 'setting-theme',
              onPress: () => setSheet('theme'),
              testID: 'more-setting-theme',
              title: t('more.theme.title'),
              trailing: t(`more.theme.current.${THEME_KEYS[mode]}`),
            },
            {
              glyph: 'polling',
              id: 'setting-polling',
              onPress: () => setSheet('polling'),
              testID: 'more-setting-polling',
              title: t('more.polling.title'),
              trailing: t(POLL_CURRENT_KEYS[interval]),
            },
          ]}
          testID="more-preferences"
          title={t('more.sections.preferences')}
        />

        <GroupedListCard
          rows={[
            {
              glyph: 'security',
              id: 'info-storage',
              subtitle: t('more.storage.subtitle'),
              title: t('more.storage.title'),
            },
            {
              glyph: 'about',
              id: 'info-version',
              testID: 'more-about',
              title: t('more.about.title'),
              trailing: version.length > 0 ? t('more.about.version', { version }) : undefined,
            },
          ]}
          testID="more-security"
          title={t('more.sections.security')}
        />
      </ScrollView>

      <BottomSheet
        onClose={() => setSheet(null)}
        testID="sheet-theme-picker"
        title={t('more.theme.title')}
        visible={sheet === 'theme'}
      >
        <OptionList
          onSelect={(value) => {
            useThemeStore.getState().setMode(value as ThemeMode);
            setSheet(null);
          }}
          options={(['system', 'light', 'dark'] as const).map((value) => ({
            label: t(`more.theme.${value}`),
            testID: `more-theme-option-${value}`,
            value,
          }))}
          selected={mode}
        />
      </BottomSheet>

      <BottomSheet
        onClose={() => setSheet(null)}
        testID="sheet-polling-interval"
        title={t('more.polling.title')}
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
            testID: `more-polling-option-${value}`,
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
