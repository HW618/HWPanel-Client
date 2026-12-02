import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { OPTIONAL_FEATURE_PAGES, type OptionalFeaturePageId } from '@/core/navigation/featurePages';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Card, EmptyState, FeaturePageHeader, SearchPill, TabIcon, textStyle } from '@/core/ui';

function paramOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

export function FeatureDirectoryScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const serverId = paramOf(params.serverId);
  const [search, setSearch] = useState('');

  const pages = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return OPTIONAL_FEATURE_PAGES.filter((page) => {
      if (needle.length === 0) {
        return true;
      }
      return `${t(page.labelKey)} ${t(page.descriptionKey)}`.toLowerCase().includes(needle);
    });
  }, [search, t]);

  const open = (id: OptionalFeaturePageId) => {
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
  };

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
      {pages.length === 0 ? (
        <EmptyState
          description={t('features.emptyBody')}
          testID="feature-directory-empty"
          title={t('features.emptyTitle')}
        />
      ) : (
        pages.map((page) => (
          <Pressable
            accessibilityLabel={t(page.labelKey)}
            accessibilityRole="button"
            key={page.id}
            onPress={() => open(page.id)}
            testID={`feature-directory-${page.id}`}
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
                      name={page.icon}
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
                      {t(page.labelKey)}
                    </Text>
                    <Text
                      style={{
                        ...textStyle(theme, 'caption'),
                        color: theme.color['text.muted'],
                      }}
                    >
                      {t(page.descriptionKey)}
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
