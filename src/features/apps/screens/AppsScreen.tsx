import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { FeatureBackLink } from '@/core/navigation/FeatureBackLink';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  EmptyState,
  ErrorState,
  FilterChipRail,
  IconButton,
  SearchPill,
  SegmentedControl,
  Skeleton,
  textStyle,
} from '@/core/ui';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { SERVERS_QUERY_KEY, listServers } from '@/features/servers/api/serverRegistry';
import { ServerSwitchPill } from '@/features/servers/components/ServerSwitchPill';
import { SwitchServerSheet } from '@/features/servers/components/SwitchServerSheet';
import { setActiveServerId, useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import type { InstalledApp } from '../api/types';
import { AppCatalogCard } from '../components/AppCatalogCard';
import { InstalledAppCard } from '../components/InstalledAppCard';
import { useAppStore } from '../hooks/useAppStore';
import { useInstalledApps } from '../hooks/useInstalledApps';

type Segment = 'installed' | 'store';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function AppsScreen() {
  const params = useLocalSearchParams<{ mode?: string | string[]; serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const segment: Segment = paramOf(params.mode) === 'installed' ? 'installed' : 'store';
  const selectSegment = useCallback(
    (next: Segment) => {
      router.setParams({ mode: next });
    },
    [router],
  );
  const [focused, setFocused] = useState(true);
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('');
  const [installedFilter, setInstalledFilter] = useState('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const filters = useMemo(
    () => ({ name: search, tags: tag.length > 0 ? [tag] : [] }),
    [search, tag],
  );

  const store = useAppStore(serverId, focused && segment === 'store', filters);
  const installed = useInstalledApps(serverId, focused, segment === 'installed');
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });

  const tags = store.tagsQuery.data ?? [];
  const catalog = useMemo(() => store.catalogQuery.data ?? [], [store.catalogQuery.data]);
  const apps = useMemo(() => installed.listQuery.data ?? [], [installed.listQuery.data]);

  const shownInstalled = useMemo(
    () => (installedFilter === 'upgradable' ? apps.filter((app) => app.canUpdate) : apps),
    [apps, installedFilter],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await (segment === 'store' ? store.refresh() : installed.refresh());
    } finally {
      setRefreshing(false);
    }
  }, [installed, segment, store]);

  const openCatalog = useCallback(
    (appId: number, key: string, name: string, description: string) => {
      router.push({
        pathname: '/(tabs)/apps/catalog/[appId]',
        params: { appId: String(appId), description, key, name, serverId },
      });
    },
    [router, serverId],
  );

  const openInstalled = useCallback(
    (app: InstalledApp) => {
      router.push({
        pathname: '/(tabs)/apps/installed/[id]',
        params: { id: String(app.id), serverId },
      });
    },
    [router, serverId],
  );

  const submitSearch = () => setSearch(searchDraft.trim());

  const activeQuery = segment === 'store' ? store.catalogQuery : installed.listQuery;
  const error = activeQuery.error ?? store.sessionQuery.error;
  const loading = activeQuery.isPending;
  const loaded = activeQuery.isSuccess;

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + layoutConfig.tabBarHeight + theme.spacing['4'],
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
        testID="apps-scroll"
      >
        <FeatureBackLink pageId="apps" testID="apps-back-to-overview" />
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['3'],
            minHeight: layoutConfig.touchTargetMin,
          }}
        >
          <ServerSwitchPill
            name={installed.server?.name ?? store.server?.name ?? ''}
            onPress={() => setSheetOpen(true)}
            online={error == null}
            testID="pill-server-switch"
          />
          <View style={{ flex: 1 }} />
          <IconButton
            accessibilityLabel={t('apps.refresh')}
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
            testID="apps-refresh"
          />
        </View>

        <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
          {t('apps.title')}
        </Text>

        <SegmentedControl
          onChange={(next) => selectSegment(next === 'installed' ? 'installed' : 'store')}
          options={[
            { label: t('apps.tabs.store'), value: 'store' },
            {
              label: t('apps.tabs.installedWithCount', { count: apps.length }),
              value: 'installed',
            },
          ]}
          testID="apps-segment"
          value={segment}
        />

        {segment === 'store' ? (
          <>
            <SearchPill
              onChangeText={setSearchDraft}
              onSubmitEditing={submitSearch}
              placeholder={t('apps.searchPlaceholder')}
              testID="apps-search"
              value={searchDraft}
            />

            <FilterChipRail
              onChange={setTag}
              options={[
                { label: t('apps.tags.all'), value: '' },
                ...tags.map((item) => ({ label: item.label, value: item.key })),
              ]}
              testID="apps-tags"
              value={tag}
            />

            {error != null ? (
              <ErrorState
                actionLabel={t('apps.retry')}
                message={
                  error instanceof PanelRequestError
                    ? error.panelError.message
                    : t('apps.store.error')
                }
                onAction={() => {
                  void onRefresh();
                }}
                testID="apps-error"
                title={t('apps.store.error')}
              />
            ) : null}

            {loading && error == null ? (
              <View style={{ gap: theme.spacing['3'] }} testID="apps-loading">
                <Skeleton height={96} radius={theme.radius.lg} />
                <Skeleton height={96} radius={theme.radius.lg} />
                <Skeleton height={96} radius={theme.radius.lg} />
              </View>
            ) : null}

            {loaded && catalog.length === 0 ? (
              <EmptyState
                description={t('apps.store.emptyBody')}
                testID="apps-store-empty"
                title={t('apps.store.emptyTitle')}
              />
            ) : null}

            {catalog.map((app) => (
              <AppCatalogCard
                app={app}
                key={app.key}
                onPress={() => {
                  if (app.installed) {
                    selectSegment('installed');
                    return;
                  }
                  openCatalog(app.id, app.key, app.name, app.description);
                }}
              />
            ))}
          </>
        ) : (
          <>
            <FilterChipRail
              onChange={setInstalledFilter}
              options={[
                { label: t('apps.installed.filters.all'), value: 'all' },
                { label: t('apps.installed.filters.upgradable'), value: 'upgradable' },
              ]}
              testID="apps-installed-filter"
              value={installedFilter}
            />

            {error != null ? (
              <ErrorState
                actionLabel={t('apps.retry')}
                message={
                  error instanceof PanelRequestError
                    ? error.panelError.message
                    : t('apps.installed.error')
                }
                onAction={() => {
                  void onRefresh();
                }}
                testID="apps-installed-error"
                title={t('apps.installed.error')}
              />
            ) : null}

            {loading && error == null ? (
              <View style={{ gap: theme.spacing['3'] }} testID="apps-installed-loading">
                <Skeleton height={112} radius={theme.radius.lg} />
                <Skeleton height={112} radius={theme.radius.lg} />
              </View>
            ) : null}

            {loaded && shownInstalled.length === 0 ? (
              <EmptyState
                description={t('apps.installed.emptyBody')}
                testID="apps-installed-empty"
                title={t('apps.installed.emptyTitle')}
              />
            ) : null}

            {shownInstalled.map((app) => (
              <InstalledAppCard app={app} key={app.id} onPress={() => openInstalled(app)} />
            ))}
          </>
        )}
      </ScrollView>

      <SwitchServerSheet
        currentId={serverId}
        onAdd={() => {
          setSheetOpen(false);
          router.push('/servers/connect');
        }}
        onClose={() => setSheetOpen(false)}
        onSelect={(nextId) => {
          setActiveServerId(nextId);
          setSheetOpen(false);
          router.navigate({
            pathname: '/(tabs)/apps',
            params: { mode: segment, serverId: nextId },
          });
        }}
        onViewAll={() => {
          setSheetOpen(false);
          router.push('/servers');
        }}
        servers={serversQuery.data ?? []}
        visible={sheetOpen}
      />
    </View>
  );
}
