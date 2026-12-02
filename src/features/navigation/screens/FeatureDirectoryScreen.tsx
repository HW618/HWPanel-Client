import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { OPTIONAL_FEATURE_PAGES, type OptionalFeaturePageId } from '@/core/navigation/featurePages';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Card, EmptyState, FeaturePageHeader, SearchPill, TabIcon, textStyle } from '@/core/ui';
import type { TabIconName } from '@/core/ui/icons/TabIcon';

function paramOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

interface DirectoryEntry {
  description: string;
  icon: TabIconName;
  id: string;
  label: string;
  onPress: () => void;
  testID: string;
}

export function FeatureDirectoryScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const serverId = paramOf(params.serverId);
  const [search, setSearch] = useState('');

  const open = useCallback(
    (id: OptionalFeaturePageId) => {
      switch (id) {
        case 'containers':
          router.push({ pathname: '/(tabs)/containers', params: { serverId } });
          return;
        case 'apps':
          router.push({ pathname: '/(tabs)/apps', params: { serverId } });
          return;
        case 'tasks':
          router.push({ pathname: '/(tabs)/tasks', params: { serverId } });
          return;
        case 'website':
          router.push({ pathname: '/(tabs)/website', params: { serverId } });
          return;
        case 'logs':
          router.push({ pathname: '/(tabs)/logs', params: { serverId } });
          return;
        case 'toolbox':
          router.push({ pathname: '/(tabs)/toolbox', params: { serverId } });
          return;
        case 'ai':
          router.push({ pathname: '/(tabs)/ai', params: { serverId } });
      }
    },
    [router, serverId],
  );

  const pageEntries = useMemo<DirectoryEntry[]>(
    () =>
      OPTIONAL_FEATURE_PAGES.map((page) => ({
        description: t(page.descriptionKey),
        icon: page.icon,
        id: page.id,
        label: t(page.labelKey),
        onPress: () => open(page.id),
        testID: `feature-directory-${page.id}`,
      })),
    [open, t],
  );

  /** Prototype directory exposes sub-pages directly; these use existing routes. */
  const shortcutEntries = useMemo<DirectoryEntry[]>(
    () => [
      {
        description: t('features.shortcuts.sshDescription'),
        icon: 'toolbox',
        id: 'shortcut-ssh',
        label: t('features.shortcuts.ssh'),
        onPress: () => router.push({ pathname: '/(tabs)/toolbox/ssh', params: { serverId } }),
        testID: 'feature-directory-shortcut-ssh',
      },
      {
        description: t('features.shortcuts.fail2banDescription'),
        icon: 'toolbox',
        id: 'shortcut-fail2ban',
        label: t('features.shortcuts.fail2ban'),
        onPress: () => router.push({ pathname: '/(tabs)/toolbox/fail2ban', params: { serverId } }),
        testID: 'feature-directory-shortcut-fail2ban',
      },
      {
        description: t('features.shortcuts.certificatesDescription'),
        icon: 'website',
        id: 'shortcut-certificates',
        label: t('features.shortcuts.certificates'),
        onPress: () =>
          router.push({
            pathname: '/(tabs)/website/manage',
            params: { serverId, tab: 'certificates' },
          }),
        testID: 'feature-directory-shortcut-certificates',
      },
      {
        description: t('features.shortcuts.sshLogsDescription'),
        icon: 'logs',
        id: 'shortcut-ssh-logs',
        label: t('features.shortcuts.sshLogs'),
        onPress: () => router.push({ pathname: '/(tabs)/logs/ssh', params: { serverId } }),
        testID: 'feature-directory-shortcut-ssh-logs',
      },
      {
        description: t('features.shortcuts.cleanupDescription'),
        icon: 'toolbox',
        id: 'shortcut-cleanup',
        label: t('features.shortcuts.cleanup'),
        onPress: () => router.push({ pathname: '/(tabs)/toolbox/clean', params: { serverId } }),
        testID: 'feature-directory-shortcut-cleanup',
      },
    ],
    [router, serverId, t],
  );

  const entries = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const all = [...pageEntries, ...shortcutEntries];
    if (needle.length === 0) {
      return all;
    }
    return all.filter((entry) =>
      `${entry.label} ${entry.description}`.toLowerCase().includes(needle),
    );
  }, [pageEntries, search, shortcutEntries]);

  return (
    <ScrollView
      contentContainerStyle={{
        gap: theme.spacing.cardGap,
        paddingBottom: insets.bottom + theme.spacing['6'],
        paddingHorizontal: theme.spacing.pageHorizontal,
        paddingTop: insets.top + theme.spacing['3'],
      }}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}
      testID="feature-directory-scroll"
    >
      <FeaturePageHeader
        onBack={() => router.back()}
        subtitle={t('features.subtitle')}
        title={t('features.title')}
      />
      <SearchPill
        onChangeText={setSearch}
        placeholder={t('features.searchPlaceholder')}
        testID="feature-directory-search"
        value={search}
      />
      {entries.length === 0 ? (
        <EmptyState
          description={t('features.emptyBody')}
          testID="feature-directory-empty"
          title={t('features.emptyTitle')}
        />
      ) : (
        entries.map((entry) => (
          <Pressable
            accessibilityLabel={entry.label}
            accessibilityRole="button"
            key={entry.id}
            onPress={entry.onPress}
            testID={entry.testID}
          >
            {({ pressed }) => (
              <Card style={{ opacity: pressed ? theme.opacity : 1 }}>
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing['3'],
                    minHeight: layoutConfig.touchTargetMin,
                  }}
                >
                  <View
                    style={{
                      alignItems: 'center',
                      backgroundColor: theme.color['brand.soft'],
                      borderRadius: theme.radius.md,
                      height: theme.spacing['12'],
                      justifyContent: 'center',
                      width: theme.spacing['12'],
                    }}
                  >
                    <TabIcon
                      color={theme.color['brand.primary']}
                      name={entry.icon}
                      size={theme.iconSize.quick}
                    />
                  </View>
                  <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                    <Text
                      style={{
                        ...textStyle(theme, 'cardTitle'),
                        color: theme.color['text.primary'],
                      }}
                    >
                      {entry.label}
                    </Text>
                    <Text
                      style={{
                        ...textStyle(theme, 'caption'),
                        color: theme.color['text.muted'],
                      }}
                    >
                      {entry.description}
                    </Text>
                  </View>
                  <Text
                    style={{
                      ...textStyle(theme, 'body'),
                      color: theme.color['text.subtle'],
                    }}
                  >
                    ›
                  </Text>
                </View>
              </Card>
            )}
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}
