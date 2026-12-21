import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatBytesParts } from '@/core/format';
import { useTranslation } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  MiniProgressBar,
  SearchPill,
  Skeleton,
  StatusChip,
  StatusDot,
  gaugeColor,
  loadTone,
  textStyle,
} from '@/core/ui';
import { SERVERS_QUERY_KEY, listServers } from '@/features/servers/api/serverRegistry';
import { setActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import type { ResourceSnapshot } from '../api/types';
import { useAllPanelOverview, type AllPanelOverviewRow } from '../hooks/useAllPanelOverview';
import { remainingOfSnapshot } from '../resources';

function formatLastSeen(iso?: string): string | null {
  if (iso == null || iso.length === 0) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function pressureOf(snapshot: ResourceSnapshot | undefined): number {
  if (snapshot == null) {
    return Number.POSITIVE_INFINITY;
  }
  const remaining = remainingOfSnapshot(snapshot);
  return Math.min(
    remaining.cpu.availablePercent,
    remaining.memory.availablePercent,
    remaining.disk.availablePercent,
  );
}

export function OverviewAllScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(true);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });
  const servers = useMemo(() => serversQuery.data ?? [], [serversQuery.data]);
  const { refresh, rows } = useAllPanelOverview(servers, focused);

  const online = rows.filter((row) => row.snapshot != null).length;
  const offline = rows.filter((row) => row.snapshot == null && row.error != null).length;
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows
      .filter((row) => {
        if (needle.length === 0) {
          return true;
        }
        return (
          row.server.name.toLowerCase().includes(needle) ||
          row.server.endpoint.toLowerCase().includes(needle)
        );
      })
      .sort((left, right) => {
        const leftOnline = left.snapshot != null;
        const rightOnline = right.snapshot != null;
        if (leftOnline !== rightOnline) {
          return leftOnline ? -1 : 1;
        }
        if (leftOnline && rightOnline) {
          const pressure = pressureOf(left.snapshot) - pressureOf(right.snapshot);
          if (pressure !== 0) {
            return pressure;
          }
        }
        const leftLoading = left.loading;
        const rightLoading = right.loading;
        if (leftLoading !== rightLoading) {
          return leftLoading ? -1 : 1;
        }
        return left.server.name.localeCompare(right.server.name, 'zh-CN');
      });
  }, [rows, search]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([serversQuery.refetch(), refresh()]);
    } finally {
      setRefreshing(false);
    }
  }, [refresh, serversQuery]);

  const openServer = (server: ServerRecord) => {
    setActiveServerId(server.id);
    router.navigate({
      params: { serverId: server.id, view: 'single' },
      pathname: '/(tabs)/overview',
    });
  };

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
        testID="overview-all-scroll"
      >
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['3'],
            minHeight: layoutConfig.touchTargetMin,
          }}
        >
          <View style={{ flex: 1, gap: theme.spacing['1'] }}>
            <Text
              numberOfLines={1}
              style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}
            >
              {t('overview.all.title')}
            </Text>
            <Text
              numberOfLines={1}
              style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
            >
              {t('overview.all.summary', { offline, online })}
            </Text>
          </View>
          <Button
            label={t('overview.all.manage')}
            onPress={() => router.push('/servers')}
            testID="overview-all-manage"
            variant="secondary"
          />
        </View>

        <SearchPill
          onChangeText={setSearch}
          placeholder={t('overview.all.searchPlaceholder')}
          testID="overview-all-search"
          value={search}
        />

        <Card testID="overview-all-notice">
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('overview.all.notice')}
          </Text>
        </Card>

        {serversQuery.error != null ? (
          <Card>
            <ErrorState
              actionLabel={t('servers.error.action')}
              message={t('servers.error.message')}
              onAction={() => {
                void serversQuery.refetch();
              }}
              title={t('servers.error.title')}
            />
          </Card>
        ) : null}

        {serversQuery.isPending ? (
          <View style={{ gap: theme.spacing.cardGap }} testID="overview-all-loading">
            <Skeleton height={190} radius={theme.radius.lg} />
            <Skeleton height={190} radius={theme.radius.lg} />
          </View>
        ) : null}

        {serversQuery.isSuccess && servers.length === 0 ? (
          <Card>
            <EmptyState
              actionLabel={t('servers.empty.action')}
              description={t('servers.empty.description')}
              onAction={() => router.push('/servers/connect')}
              title={t('servers.empty.title')}
            />
          </Card>
        ) : null}

        {serversQuery.isSuccess && servers.length > 0 && shown.length === 0 ? (
          <Card>
            <EmptyState title={t('overview.all.noMatches')} />
          </Card>
        ) : null}

        {shown.map((row) => (
          <PanelResourceCard key={row.server.id} onPress={() => openServer(row.server)} row={row} />
        ))}
      </ScrollView>
    </View>
  );
}

function PanelResourceCard({ row, onPress }: { row: AllPanelOverviewRow; onPress: () => void }) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const lastSeen = formatLastSeen(row.server.lastSeenAt);
  const offline = row.snapshot == null && row.error != null;

  if (row.snapshot == null) {
    return (
      <Card
        style={{
          backgroundColor: theme.color['bg.surfaceMuted'],
          opacity: theme.opacityTokens.offlineCard,
        }}
        testID={`overview-panel-${row.server.id}`}
      >
        <View style={{ gap: theme.spacing['2'] }}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
            <View
              style={{
                alignItems: 'center',
                backgroundColor: theme.color['bg.segmentedTrack'],
                borderRadius: theme.radius.md,
                height: theme.spacing['8'],
                justifyContent: 'center',
                width: theme.spacing['8'],
              }}
            >
              <StatusDot tone={offline ? 'danger' : 'neutral'} />
            </View>
            <View style={{ flex: 1, gap: theme.spacing['1'] }}>
              <Text
                numberOfLines={1}
                style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
              >
                {row.server.name}
              </Text>
              <Text
                numberOfLines={1}
                style={{ ...textStyle(theme, 'code'), color: theme.color['text.muted'] }}
              >
                {row.server.endpoint}
              </Text>
            </View>
            <StatusChip
              label={offline ? t('overview.all.offline') : t('servers.status.checking')}
              tone={offline ? 'danger' : 'neutral'}
            />
          </View>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {offline
              ? lastSeen != null
                ? t('overview.all.lastSeen', { time: lastSeen })
                : t('overview.all.neverOnline')
              : t('overview.all.loading')}
          </Text>
        </View>
      </Card>
    );
  }

  const remaining = remainingOfSnapshot(row.snapshot);
  const memory = formatBytesParts(remaining.memory.availableBytes);
  const disk = formatBytesParts(remaining.disk.availableBytes);

  return (
    <Card onPress={onPress} testID={`overview-panel-${row.server.id}`}>
      <View style={{ gap: theme.spacing['3'] }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
          <View
            style={{
              alignItems: 'center',
              backgroundColor: theme.color['brand.primary'],
              borderRadius: theme.radius.md,
              height: theme.spacing['8'],
              justifyContent: 'center',
              width: theme.spacing['8'],
            }}
          >
            <Text style={{ ...textStyle(theme, 'badge'), color: theme.color['text.onBrand'] }}>
              {row.server.name.trim().slice(0, 2).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1, gap: theme.spacing['1'] }}>
            <Text
              numberOfLines={1}
              style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
            >
              {row.server.name}
            </Text>
            <Text
              numberOfLines={1}
              style={{ ...textStyle(theme, 'code'), color: theme.color['text.muted'] }}
            >
              {row.server.endpoint}
            </Text>
          </View>
          <StatusChip label={t('servers.status.online')} tone="success" />
        </View>

        <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
          <MiniResource
            dimension="cpu"
            label={t('overview.all.cpuRemaining')}
            remaining={remaining.cpu.availablePercent}
            unit="%"
            usedPercent={remaining.cpu.usedPercent}
            value={String(Math.round(remaining.cpu.availablePercent))}
          />
          <MiniResource
            dimension="memory"
            label={t('overview.all.memoryRemaining')}
            remaining={remaining.memory.availablePercent}
            unit={memory.unit}
            usedPercent={remaining.memory.usedPercent}
            value={memory.value}
          />
          <MiniResource
            dimension="disk"
            label={t('overview.all.diskRemaining')}
            remaining={remaining.disk.availablePercent}
            unit={disk.unit}
            usedPercent={remaining.disk.usedPercent}
            value={disk.value}
          />
        </View>

        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {t('overview.all.viewDetail')}
        </Text>
      </View>
    </Card>
  );
}

interface MiniResourceProps {
  dimension: 'cpu' | 'memory' | 'disk';
  label: string;
  value: string;
  unit: string;
  remaining: number;
  usedPercent: number;
}

function MiniResource({
  dimension,
  label,
  value,
  unit,
  remaining,
  usedPercent,
}: MiniResourceProps) {
  const theme = useAppTheme();
  const tone = loadTone(usedPercent);
  const valueColor =
    tone === 'danger'
      ? theme.color['status.dangerText']
      : tone === 'warning'
        ? theme.color['status.warningText']
        : theme.color['text.primary'];

  return (
    <View style={{ flex: 1, gap: theme.spacing['1'] }}>
      <Text
        numberOfLines={1}
        style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
      >
        {label}
      </Text>
      <Text numberOfLines={1} style={{ ...textStyle(theme, 'bodyMedium'), color: valueColor }}>
        {value}
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {unit}
        </Text>
      </Text>
      <MiniProgressBar color={gaugeColor(theme, dimension, usedPercent)} percent={remaining} />
    </View>
  );
}
