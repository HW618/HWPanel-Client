import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { FeatureBackLink } from '@/core/navigation/FeatureBackLink';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  FilterChipRail,
  IconButton,
  SearchPill,
  Skeleton,
  textStyle,
} from '@/core/ui';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import type { WebsiteSummary } from '../api/types';
import { WebsiteCard } from '../components/WebsiteCard';
import { useWebsites } from '../hooks/useWebsites';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const FILTER_KEYS = {
  all: 'websites.filters.all',
  running: 'websites.filters.running',
  stopped: 'websites.filters.stopped',
  sslWarning: 'websites.filters.sslWarning',
} as const;

type Filter = keyof typeof FILTER_KEYS;

function matchesFilter(site: WebsiteSummary, filter: Filter): boolean {
  if (filter === 'running') {
    return site.status.toLowerCase() === 'running';
  }
  if (filter === 'stopped') {
    return site.status.toLowerCase() !== 'running';
  }
  if (filter === 'sslWarning') {
    return site.sslDaysLeft != null && site.sslDaysLeft <= 30;
  }
  return true;
}

/** Standalone read-only website feature page (no write affordances). */
export function WebsitesScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const [focused, setFocused] = useState(true);
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const { list, listQuery, refresh } = useWebsites(serverId, focused);
  const openCreate = useCallback(() => {
    router.push({ params: { serverId }, pathname: '/(tabs)/website/new' });
  }, [router, serverId]);

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return list.filter((site) => {
      if (!matchesFilter(site, filter)) {
        return false;
      }
      if (needle.length === 0) {
        return true;
      }
      return (
        site.primaryDomain.toLowerCase().includes(needle) ||
        site.alias.toLowerCase().includes(needle) ||
        site.remark.toLowerCase().includes(needle)
      );
    });
  }, [filter, list, search]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  const error = listQuery.error;

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom:
            insets.bottom +
            layoutConfig.tabBarHeight +
            layoutConfig.touchTargetMin +
            theme.spacing['6'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            onRefresh={() => {
              void onRefresh();
            }}
            refreshing={refreshing}
            tintColor={theme.color['brand.primary']}
          />
        }
        testID="websites-scroll"
      >
        <FeatureBackLink pageId="website" testID="websites-back-to-overview" />
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['2'],
            minHeight: layoutConfig.touchTargetMin,
          }}
        >
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'], flex: 1 }}
          >
            {t('websites.title')}
          </Text>
          <IconButton
            accessibilityLabel={t('websites.createAction')}
            icon={
              <Text
                style={{
                  color: theme.color['brand.primary'],
                  fontFamily: theme.typography.cardTitle.fontFamily,
                  fontSize: theme.typography.cardTitle.fontSize,
                  fontWeight: theme.typography.cardTitle.fontWeight,
                  lineHeight: theme.typography.cardTitle.lineHeight,
                }}
              >
                +
              </Text>
            }
            onPress={openCreate}
            testID="websites-create"
          />
          <IconButton
            accessibilityLabel={t('websites.refresh')}
            disabled={refreshing}
            icon={
              <RefreshIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => {
              void onRefresh();
            }}
            testID="websites-refresh"
          />
        </View>

        <Card testID="websites-notice">
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('websites.notice')}
          </Text>
        </Card>

        <SearchPill
          onChangeText={setSearchDraft}
          onSubmitEditing={() => setSearch(searchDraft)}
          placeholder={t('websites.searchPlaceholder')}
          testID="websites-search"
          value={searchDraft}
        />

        <FilterChipRail
          onChange={(value) => setFilter(value as Filter)}
          options={(Object.keys(FILTER_KEYS) as Filter[]).map((value) => ({
            label: t(FILTER_KEYS[value]),
            value,
          }))}
          testID="websites-filter"
          value={filter}
        />

        {error != null ? (
          <ErrorState
            actionLabel={t('websites.retry')}
            message={
              error instanceof PanelRequestError
                ? error.panelError.message
                : t('websites.list.errorBody')
            }
            onAction={() => {
              void onRefresh();
            }}
            title={t('websites.list.error')}
          />
        ) : null}

        {listQuery.isLoading && list.length === 0 ? (
          <View style={{ gap: theme.spacing.cardGap }} testID="websites-loading">
            <Skeleton height={96} radius={theme.radius.lg} />
            <Skeleton height={96} radius={theme.radius.lg} />
            <Skeleton height={96} radius={theme.radius.lg} />
          </View>
        ) : null}

        {!listQuery.isLoading && error == null && list.length === 0 ? (
          <EmptyState
            actionLabel={t('websites.createAction')}
            description={t('websites.list.emptyBody')}
            onAction={openCreate}
            testID="websites-empty"
            title={t('websites.list.emptyTitle')}
          />
        ) : null}

        {error == null && list.length > 0 && shown.length === 0 ? (
          <EmptyState
            description={t('websites.list.emptyFilterBody')}
            testID="websites-empty-filter"
            title={t('websites.list.emptyFilterTitle')}
          />
        ) : null}

        {shown.map((site) => (
          <WebsiteCard
            key={site.id}
            onPress={() =>
              router.push({
                pathname: '/(tabs)/website/[siteId]',
                params: { serverId, siteId: String(site.id) },
              })
            }
            site={site}
          />
        ))}
      </ScrollView>

      <View
        style={{
          backgroundColor: theme.color['bg.canvas'],
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          bottom: insets.bottom + layoutConfig.tabBarHeight,
          left: 0,
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingVertical: theme.spacing['3'],
          position: 'absolute',
          right: 0,
        }}
      >
        <Button
          fullWidth
          label={t('websites.createAction')}
          onPress={openCreate}
          testID="websites-create-bottom"
        />
      </View>
    </View>
  );
}
