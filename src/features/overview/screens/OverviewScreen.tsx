import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatBytes, formatRate } from '@/core/format';
import { useTranslation } from '@/core/i18n';
import { useOverviewPollMs } from '@/core/preferences/preferences';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Button, Card, ErrorState, IconButton, Skeleton, textStyle } from '@/core/ui';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { StatusDot } from '@/core/ui/StatusDot';
import { SERVERS_QUERY_KEY, listServers } from '@/features/servers/api/serverRegistry';
import { setActiveServerId, useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import { PanelRequestError } from '../api/overview';
import { rootDisk } from '../api/parse';
import { HostGreetingStrip } from '../components/HostGreetingStrip';
import { MetricSummaryCard } from '../components/MetricSummaryCard';
import { ProcessTopCard } from '../components/ProcessTopCard';
import { ResourceOverviewCard } from '../components/ResourceOverviewCard';
import { ServerSwitchPill } from '../components/ServerSwitchPill';
import { SwitchServerSheet } from '../components/SwitchServerSheet';
import { useOverviewData } from '../hooks/useOverviewData';
import { useTransferRates } from '../hooks/useTransferRates';

export function OverviewScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const serverId = useActiveServerId(
    Array.isArray(params.serverId) ? params.serverId[0] : params.serverId,
  );
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const pollMs = useOverviewPollMs();
  const insets = useSafeAreaInsets();

  const [focused, setFocused] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const overview = useOverviewData(serverId, focused);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });

  const snapshot = overview.snapshotQuery.data;
  const rates = useTransferRates(serverId, snapshot);
  const error = overview.snapshotQuery.error ?? overview.sessionQuery.error;
  const missing = serverId.length === 0 || (overview.serverQuery.isSuccess && !overview.server);

  const { refresh } = overview;
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  const openMetric = useCallback(
    (tab: 'cpu' | 'memory' | 'disk' | 'network' | 'processes') => {
      router.push({
        pathname: '/(tabs)/overview/metrics/[tab]',
        params: { serverId, tab },
      });
    },
    [router, serverId],
  );

  if (missing) {
    return (
      <View
        style={{
          backgroundColor: theme.color['bg.canvas'],
          flex: 1,
          justifyContent: 'center',
          paddingBottom: insets.bottom,
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top,
        }}
      >
        <Card>
          <ErrorState
            actionLabel={t('overview.missing.action')}
            message={t('overview.missing.message')}
            onAction={() => router.replace('/servers')}
            title={t('overview.missing.title')}
          />
        </Card>
      </View>
    );
  }

  const server = overview.server;
  const host = overview.hostQuery.data;
  const root = rootDisk(snapshot?.disks ?? []);
  const disk = root ?? { path: '', percent: 0, total: 0, used: 0 };

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + layoutConfig.tabBarHeight + theme.spacing['4'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        refreshControl={
          <RefreshControl
            onRefresh={() => {
              void onRefresh();
            }}
            refreshing={refreshing}
            tintColor={theme.color['brand.primary']}
          />
        }
        testID="overview-scroll"
      >
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['3'],
            minHeight: layoutConfig.touchTargetMin,
          }}
        >
          <ServerSwitchPill
            name={server?.name ?? ''}
            onPress={() => setSheetOpen(true)}
            online={!error}
            testID="pill-server-switch"
          />
          <View style={{ flex: 1 }} />
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
            <StatusDot tone={error ? 'danger' : 'success'} />
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {pollMs === false
                ? t('overview.live.manual')
                : t('overview.live.interval', { seconds: pollMs / 1000 })}
            </Text>
          </View>
          <IconButton
            accessibilityLabel={t('overview.refresh')}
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
          />
        </View>

        {host != null ? (
          <HostGreetingStrip
            hostname={host.hostname}
            os={host.os}
            panelVersion={server?.panelVersion}
            uptimeSeconds={snapshot?.uptimeSeconds}
          />
        ) : null}

        {error != null ? (
          <Card>
            <ErrorState
              message={
                error instanceof PanelRequestError
                  ? error.panelError.message
                  : t('overview.offline.message')
              }
              title={t('overview.offline.title')}
            />
            <View style={{ gap: theme.spacing['2'] }}>
              <Button
                fullWidth
                label={t('overview.offline.retry')}
                onPress={() => {
                  void onRefresh();
                }}
              />
              <Button
                fullWidth
                label={t('overview.offline.settings')}
                onPress={() => router.push({ pathname: '/servers/connect', params: { serverId } })}
                variant="secondary"
              />
              <Button
                fullWidth
                label={t('overview.offline.switch')}
                onPress={() => setSheetOpen(true)}
                variant="ghost"
              />
            </View>
          </Card>
        ) : null}

        {snapshot == null && error == null ? <OverviewSkeleton /> : null}

        {snapshot != null ? (
          <>
            <ResourceOverviewCard
              cpuCores={host?.cpuLogicalCores ?? 0}
              cpuPercent={snapshot.cpuPercent}
              disk={disk}
              load={snapshot.load}
              memory={snapshot.memory}
              onPressDimension={openMetric}
              swap={snapshot.swap}
            />
            <View style={{ flexDirection: 'row', gap: theme.spacing.cardGap }}>
              <MetricSummaryCard
                badge={host?.ipAddress}
                footer={t('overview.network.total', {
                  recv: formatBytes(snapshot.net.recv),
                  sent: formatBytes(snapshot.net.sent),
                })}
                onPress={() => openMetric('network')}
                rows={[
                  {
                    color: theme.color['chart.netUp'],
                    label: t('overview.network.up'),
                    value: formatRate(rates.up),
                  },
                  {
                    color: theme.color['chart.netDown'],
                    label: t('overview.network.down'),
                    value: formatRate(rates.down),
                  },
                ]}
                title={t('overview.network.title')}
              />
              <MetricSummaryCard
                badge={t('overview.diskIo.mounts', { count: snapshot.disks.length })}
                footer={root != null ? t('overview.diskIo.footer', { path: root.path }) : undefined}
                onPress={() => openMetric('disk')}
                rows={[
                  { label: t('overview.diskIo.read'), value: formatRate(rates.read) },
                  { label: t('overview.diskIo.write'), value: formatRate(rates.write) },
                ]}
                title={t('overview.diskIo.title')}
              />
            </View>
            <ProcessTopCard
              onChangeSort={overview.setSort}
              onPressMore={() => openMetric('processes')}
              rows={overview.processQuery.data ?? []}
              sort={overview.sort}
            />
          </>
        ) : null}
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
          router.replace({ pathname: '/(tabs)/overview', params: { serverId: nextId } });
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

function OverviewSkeleton() {
  const theme = useAppTheme();

  return (
    <View style={{ gap: theme.spacing.cardGap }} testID="overview-loading">
      <Skeleton height={layoutConfig.touchTargetMin} radius={theme.radius.md} />
      <Skeleton height={220} radius={theme.radius.lg} />
      <View style={{ flexDirection: 'row', gap: theme.spacing.cardGap }}>
        <Skeleton height={120} radius={theme.radius.lg} style={{ flex: 1 }} />
        <Skeleton height={120} radius={theme.radius.lg} style={{ flex: 1 }} />
      </View>
      <Skeleton height={200} radius={theme.radius.lg} />
    </View>
  );
}
