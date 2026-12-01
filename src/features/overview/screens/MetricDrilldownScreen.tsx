import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useTranslation } from '@/core/i18n';
import { usePollingGate } from '@/core/query/polling';
import { useAppTheme } from '@/core/theme';
import { Card, ErrorState, IconButton, textStyle } from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';

import { useServerSnapshot } from '../hooks/useServerSnapshot';
import { useProcessStream } from '../hooks/useProcessStream';
import { useTransferRates } from '../hooks/useTransferRates';
import { fetchMonitorSetting, fetchHistory, type HistoryRange } from '../api/history';
import { fetchNetOptions } from '../api/overview';
import { CpuDetailCard } from '../components/CpuDetailCard';
import { DiskDetailCard } from '../components/DiskDetailCard';
import { HistorySection, type HistoryStatus } from '../components/HistorySection';
import { MemoryDetailCard } from '../components/MemoryDetailCard';
import { NetworkDetailCard } from '../components/NetworkDetailCard';
import { PillTabs, type PillTabOption } from '../components/PillTabs';
import { ProcessTable } from '../components/ProcessTable';

const TABS = ['cpu', 'memory', 'disk', 'network', 'processes'] as const;
type MetricTab = (typeof TABS)[number];

const TAB_LABEL_KEY = {
  cpu: 'metrics.tabs.cpu',
  memory: 'metrics.tabs.memory',
  disk: 'metrics.tabs.disk',
  network: 'metrics.tabs.network',
  processes: 'metrics.tabs.processes',
} as const;

function asTab(value: string | undefined): MetricTab {
  return TABS.includes(value as MetricTab) ? (value as MetricTab) : 'cpu';
}

/** Five-dimension drill-down (AC-03.2): live detail plus 1h/6h/24h history. */
export function MetricDrilldownScreen() {
  const params = useLocalSearchParams<{ serverId?: string; tab?: string }>();
  const serverId = typeof params.serverId === 'string' ? params.serverId : '';
  const tab = asTab(typeof params.tab === 'string' ? params.tab : undefined);
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();

  const [focused, setFocused] = useState(true);
  const [range, setRange] = useState<HistoryRange>('1h');
  const [iface, setIface] = useState('all');
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const active = usePollingGate(focused);
  const source = useServerSnapshot(serverId, active, tab === 'network' ? iface : 'all');
  const session = source.session;
  const sessionId = serverId;

  const snapshot = source.snapshotQuery.data;
  const rates = useTransferRates(sessionId, snapshot, tab === 'network' ? iface : tab);

  const netOptionsQuery = useQuery({
    queryKey: [serverId, 'overview', 'netOptions'],
    queryFn: () => fetchNetOptions(session!),
    enabled: session != null && tab === 'network',
    retry: false,
    staleTime: 60 * 60_000,
  });

  const historyEnabled = tab !== 'processes';
  const historyTab = tab === 'processes' ? null : tab;
  const settingQuery = useQuery({
    queryKey: [serverId, 'monitor', 'setting'],
    queryFn: () => fetchMonitorSetting(session!),
    enabled: session != null && historyEnabled,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const monitorDisabled = settingQuery.data?.enabled === false;
  const historyQuery = useQuery({
    queryKey: [serverId, 'monitor', 'history', tab, range],
    queryFn: () => fetchHistory(session!, { range, tab: historyTab! }),
    enabled: session != null && historyTab != null && !monitorDisabled,
    retry: false,
    staleTime: 60_000,
  });

  const historyPoints = historyQuery.data?.points ?? [];
  const historyError =
    historyQuery.data == null
      ? historyQuery.error
      : historyPoints.length === 0
        ? settingQuery.error
        : null;
  const historyLoading =
    (historyQuery.data == null && (historyQuery.error == null || historyQuery.isFetching)) ||
    (historyQuery.data != null &&
      historyPoints.length === 0 &&
      settingQuery.data == null &&
      (settingQuery.error == null || settingQuery.isFetching));

  const historyStatus: HistoryStatus = monitorDisabled
    ? 'disabled'
    : historyLoading
      ? 'loading'
      : historyError != null
        ? 'error'
        : 'ready';
  const historyErrorMessage =
    historyError instanceof PanelRequestError ? historyError.panelError.message : undefined;

  const stream = useProcessStream(session, tab === 'processes');
  const { refetch } = source;
  const onRetryHistory = useCallback(async () => {
    if (!historyEnabled || session == null) {
      return;
    }
    if (settingQuery.error != null || settingQuery.data == null) {
      const setting = await settingQuery.refetch();
      if (setting.data?.enabled === false) {
        return;
      }
    }
    await historyQuery.refetch();
  }, [historyEnabled, historyQuery, session, settingQuery]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
      if (historyEnabled && session != null) {
        const setting = await settingQuery.refetch();
        if (setting.data?.enabled !== false) {
          await historyQuery.refetch();
        }
      }
      if (tab === 'processes') {
        stream.reload();
      }
    } finally {
      setRefreshing(false);
    }
  }, [historyEnabled, historyQuery, refetch, session, settingQuery, stream, tab]);

  const missing =
    serverId.length === 0 ||
    (source.serverQuery.isSuccess && source.server == null) ||
    source.sessionQuery.error != null;

  if (missing) {
    return (
      <Shell>
        <Card>
          <ErrorState
            actionLabel={t('overview.missing.action')}
            message={t('overview.missing.message')}
            onAction={() => router.replace('/servers')}
            title={t('overview.missing.title')}
          />
        </Card>
      </Shell>
    );
  }

  const tabOptions: PillTabOption[] = TABS.map((value) => ({
    label: t(TAB_LABEL_KEY[value]),
    value,
  }));
  const chartWidth = Math.max(
    0,
    windowWidth - theme.spacing.pageHorizontal * 2 - theme.spacing.cardPadding * 2,
  );

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['4'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['2'],
        }}
        testID="metrics-scroll"
      >
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['2'],
            minHeight: 48,
          }}
        >
          <IconButton
            accessibilityLabel={t('metrics.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
          />
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t(TAB_LABEL_KEY[tab])}
          </Text>
          <View style={{ flex: 1 }} />
          <IconButton
            accessibilityLabel={t('metrics.refresh')}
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

        <PillTabs
          onChange={(value) => {
            router.replace({
              pathname: '/(tabs)/overview/metrics/[tab]',
              params: { serverId, tab: value },
            });
          }}
          options={tabOptions}
          value={tab}
        />

        {snapshot == null && source.snapshotQuery.error == null ? (
          <Card>
            <View style={{ alignItems: 'center', paddingVertical: theme.spacing['6'] }}>
              <ActivityIndicator color={theme.color['brand.primary']} />
              <Text
                style={{
                  ...textStyle(theme, 'caption'),
                  color: theme.color['text.muted'],
                  marginTop: theme.spacing['2'],
                }}
              >
                {t('metrics.loading')}
              </Text>
            </View>
          </Card>
        ) : null}

        {source.snapshotQuery.error != null ? (
          <Card>
            <ErrorState
              actionLabel={t('overview.offline.retry')}
              message={t('overview.offline.message')}
              onAction={() => {
                void onRefresh();
              }}
              title={t('overview.offline.title')}
            />
          </Card>
        ) : null}

        {snapshot != null ? (
          <>
            {tab === 'cpu' ? (
              <CpuDetailCard
                cores={source.hostQuery.data?.cpuCores ?? 0}
                logicalCores={source.hostQuery.data?.cpuLogicalCores ?? 0}
                model={source.hostQuery.data?.cpuModelName}
                perCore={snapshot.cpuDetailedPercent}
              />
            ) : null}
            {tab === 'memory' ? (
              <MemoryDetailCard memory={snapshot.memory} swap={snapshot.swap} />
            ) : null}
            {tab === 'disk' ? <DiskDetailCard disks={snapshot.disks} rates={rates} /> : null}
            {tab === 'network' ? (
              <NetworkDetailCard
                interfaces={netOptionsQuery.data ?? ['all']}
                onSelect={setIface}
                rates={rates}
                selected={iface}
                totals={snapshot.net}
              />
            ) : null}
            {tab !== 'processes' ? (
              <HistorySection
                color={historyColor(theme, tab)}
                errorMessage={historyErrorMessage}
                onChangeRange={setRange}
                onRetry={() => {
                  void onRetryHistory();
                }}
                range={range}
                series={historyQuery.data}
                status={historyStatus}
                width={chartWidth}
              />
            ) : null}
          </>
        ) : null}

        {/* The process stream is independent of the snapshot poll. */}
        {tab === 'processes' ? (
          <ProcessTable error={stream.error} onReload={stream.reload} rows={stream.rows} />
        ) : null}
      </ScrollView>
    </View>
  );
}

const HISTORY_COLOR: Record<Exclude<MetricTab, 'processes'>, string> = {
  cpu: 'chart.cpu',
  memory: 'chart.memory',
  disk: 'chart.disk',
  network: 'chart.netDown',
};

type Theme = ReturnType<typeof useAppTheme>;

function historyColor(theme: Theme, tab: MetricTab): string {
  const token = HISTORY_COLOR[tab === 'processes' ? 'cpu' : tab] as keyof Theme['color'];
  return theme.color[token];
}

function Shell({ children }: { children: ReactNode }) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();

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
      {children}
    </View>
  );
}
