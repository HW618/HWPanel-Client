import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { FeatureBackLink } from '@/core/navigation/FeatureBackLink';
import { composeStatus, containerFilterOf } from '@/core/status';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  EmptyState,
  ErrorState,
  FilterChipRail,
  IconButton,
  SearchPill,
  SegmentedControl,
  Skeleton,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { ServerSwitchPill } from '@/features/servers/components/ServerSwitchPill';
import { SwitchServerSheet } from '@/features/servers/components/SwitchServerSheet';
import { SERVERS_QUERY_KEY, listServers } from '@/features/servers/api/serverRegistry';
import { setActiveServerId, useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import { operateContainer } from '../api/containers';
import { operateCompose } from '../api/compose';
import type { ComposeSummary, ContainerAction, ContainerSummary } from '../api/types';
import { ComposeActionSheet, type ComposeMenuAction } from '../components/ComposeActionSheet';
import { ComposeCard } from '../components/ComposeCard';
import { ContainerActionSheet } from '../components/ContainerActionSheet';
import { ContainerCard } from '../components/ContainerCard';
import { useContainers } from '../hooks/useContainers';

type Segment = 'containers' | 'compose';

const FILTER_KEYS = {
  abnormal: 'containers.filters.abnormal',
  all: 'containers.filters.all',
  running: 'containers.filters.running',
  stopped: 'containers.filters.stopped',
} as const;

const COMPOSE_FILTER_KEYS = {
  all: 'containers.filters.all',
  partial: 'status.compose.partial',
  running: 'containers.filters.running',
  stopped: 'containers.filters.stopped',
} as const;

const TOAST_KEYS = {
  remove: 'containers.detail.toast.deleted',
  restart: 'containers.detail.toast.restarted',
  start: 'containers.detail.toast.started',
  stop: 'containers.detail.toast.stopped',
} as const;

const COMPOSE_TOAST_KEYS = {
  delete: 'containers.compose.toast.deleted',
  rebuild: 'containers.compose.toast.rebuilt',
  restart: 'containers.compose.toast.restarted',
} as const;

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function ContainersScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const [focused, setFocused] = useState(true);
  const [segment, setSegment] = useState<Segment>('containers');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [actionTarget, setActionTarget] = useState<ContainerSummary | null>(null);
  const [composeActionTarget, setComposeActionTarget] = useState<ComposeSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pending, setPending] = useState<{ name: string; action: ContainerAction } | null>(null);
  const [composePending, setComposePending] = useState<{
    action: ComposeMenuAction;
    name: string;
  } | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const { composeQuery, listQuery, refresh, server, session, sessionQuery, statusQuery } =
    useContainers(serverId, focused);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });

  const containers = useMemo(() => listQuery.data ?? [], [listQuery.data]);
  const projects = useMemo(() => composeQuery.data ?? [], [composeQuery.data]);
  const counts = statusQuery.data;

  const showToast = (message: string, tone: Tone) => setToast({ message, tone });

  const filteredContainers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return containers.filter((container) => {
      if (filter !== 'all' && containerFilterOf(container.state) !== filter) {
        return false;
      }
      if (needle.length === 0) {
        return true;
      }
      return (
        container.name.toLowerCase().includes(needle) ||
        container.image.toLowerCase().includes(needle)
      );
    });
  }, [containers, filter, search]);

  const filteredProjects = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return projects.filter((project) => {
      if (filter !== 'all' && composeStatus(project.running, project.total).labelKey !== filter) {
        return false;
      }
      return needle.length === 0 || project.name.toLowerCase().includes(needle);
    });
  }, [filter, projects, search]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  const runAction = useCallback(
    async (name: string, action: ContainerAction): Promise<boolean> => {
      if (session == null) {
        return false;
      }
      setPending({ action, name });
      try {
        await operateContainer(session, action, name);
        await refresh();
        showToast(t(TOAST_KEYS[action]), 'success');
        return true;
      } catch {
        showToast(t('containers.detail.toast.failed'), 'danger');
        return false;
      } finally {
        setPending(null);
      }
    },
    [refresh, session, t],
  );

  const openDetail = (container: ContainerSummary) => {
    router.push({
      pathname: '/(tabs)/containers/[kind]/[id]',
      params: { id: container.name, kind: 'container', serverId },
    });
  };

  const openLogs = (container: ContainerSummary) => {
    router.push({
      pathname: '/(tabs)/containers/[kind]/[id]',
      params: { id: container.name, kind: 'container', serverId, tab: 'logs' },
    });
  };

  const confirmLifecycle = (container: ContainerSummary, action: 'start' | 'stop' | 'restart') => {
    const copy = {
      restart: {
        body: t('containers.confirm.restartBody', { name: container.name }),
        confirmLabel: t('containers.confirm.restart'),
        title: t('containers.confirm.restartTitle'),
      },
      start: {
        body: t('containers.confirm.startBody', { name: container.name }),
        confirmLabel: t('containers.confirm.start'),
        title: t('containers.confirm.startTitle'),
      },
      stop: {
        body: t('containers.confirm.stopBody', { name: container.name }),
        confirmLabel: t('containers.confirm.stop'),
        title: t('containers.confirm.stopTitle'),
      },
    }[action];

    void confirm({
      cancelLabel: t('containers.detail.delete.cancel'),
      confirmLabel: copy.confirmLabel,
      description: copy.body,
      onConfirm: async () => {
        const ok = await runAction(container.name, action);
        if (!ok) {
          throw new Error('operation failed');
        }
      },
      title: copy.title,
      tone: 'warning',
    });
  };

  const confirmDelete = (container: ContainerSummary) => {
    const running = containerFilterOf(container.state) === 'running';
    void confirm({
      cancelLabel: t('containers.detail.delete.cancel'),
      checkboxes: running
        ? [
            {
              key: 'force',
              label: t('containers.detail.delete.force'),
              required: true,
            },
          ]
        : undefined,
      confirmLabel: t('containers.detail.delete.confirm'),
      description: t('containers.detail.delete.description', { name: container.name }),
      onConfirm: async () => {
        const ok = await runAction(container.name, 'remove');
        if (!ok) {
          throw new Error('delete failed');
        }
      },
      title: t('containers.detail.delete.title'),
      tone: 'danger',
    });
  };

  const handleAction = (container: ContainerSummary, action: ContainerAction) => {
    if (action === 'remove') {
      confirmDelete(container);
      return;
    }
    confirmLifecycle(container, action);
  };

  const runComposeAction = useCallback(
    async (project: ComposeSummary, action: ComposeMenuAction): Promise<boolean> => {
      if (session == null || project.paths.length === 0) {
        return false;
      }
      setComposePending({ action, name: project.name });
      try {
        await operateCompose(session, {
          name: project.name,
          operation: action,
          path: project.paths.join(','),
          withFile: true,
        });
        await refresh();
        showToast(t(COMPOSE_TOAST_KEYS[action]), 'success');
        return true;
      } catch {
        showToast(t('containers.compose.toast.failed'), 'danger');
        return false;
      } finally {
        setComposePending(null);
      }
    },
    [refresh, session, t],
  );

  const confirmComposeAction = (project: ComposeSummary, action: ComposeMenuAction) => {
    const copy = {
      delete: {
        body: t('containers.compose.confirm.deleteBody', {
          count: project.total,
          name: project.name,
        }),
        confirmLabel: t('containers.compose.confirm.delete'),
        title: t('containers.compose.confirm.deleteTitle'),
        tone: 'danger' as const,
      },
      rebuild: {
        body: t('containers.compose.confirm.rebuildBody', { name: project.name }),
        confirmLabel: t('containers.compose.confirm.rebuild'),
        title: t('containers.compose.confirm.rebuildTitle'),
        tone: 'warning' as const,
      },
      restart: {
        body: t('containers.compose.confirm.restartBody', { name: project.name }),
        confirmLabel: t('containers.compose.confirm.restart'),
        title: t('containers.compose.confirm.restartTitle'),
        tone: 'warning' as const,
      },
    }[action];

    void confirm({
      cancelLabel: t('containers.compose.confirm.cancel'),
      confirmLabel: copy.confirmLabel,
      description: copy.body,
      onConfirm: async () => {
        const ok = await runComposeAction(project, action);
        if (!ok) {
          throw new Error('compose operation failed');
        }
      },
      title: copy.title,
      tone: copy.tone,
    });
  };

  const openComposeLogs = (project: ComposeSummary) => {
    router.push({
      pathname: '/(tabs)/containers/[kind]/[id]',
      params: { id: project.name, kind: 'compose', serverId, tab: 'logs' },
    });
  };

  const openComposeYaml = (project: ComposeSummary) => {
    router.push({
      pathname: '/(tabs)/containers/[kind]/[id]',
      params: { id: project.name, kind: 'compose', serverId, tab: 'yaml' },
    });
  };

  const error = listQuery.error ?? sessionQuery.error;
  const loaded = segment === 'containers' ? listQuery.isSuccess : composeQuery.isSuccess;
  const loading = segment === 'containers' ? listQuery.isPending : composeQuery.isPending;
  const shown = segment === 'containers' ? filteredContainers : filteredProjects;

  const filterOptions =
    segment === 'containers'
      ? (['all', 'running', 'stopped', 'abnormal'] as const).map((value) => ({
          label: t(FILTER_KEYS[value]),
          value,
        }))
      : (['all', 'running', 'partial', 'stopped'] as const).map((value) => ({
          label: t(COMPOSE_FILTER_KEYS[value]),
          value,
        }));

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
        testID="containers-scroll"
      >
        <FeatureBackLink pageId="containers" testID="containers-back-to-overview" />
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
          <IconButton
            accessibilityLabel={t('containers.refresh')}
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
            testID="containers-refresh"
          />
        </View>

        <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
          {t('containers.title')}
        </Text>

        <SegmentedControl
          onChange={(next) => {
            setSegment(next === 'compose' ? 'compose' : 'containers');
            setFilter('all');
          }}
          options={[
            {
              label: t('containers.tabs.containersWithCount', {
                count: counts?.all ?? containers.length,
              }),
              value: 'containers',
            },
            {
              label: t('containers.tabs.composeWithCount', { count: projects.length }),
              value: 'compose',
            },
          ]}
          testID="containers-segment"
          value={segment}
        />

        <SearchPill
          onChangeText={setSearch}
          placeholder={
            segment === 'containers'
              ? t('containers.searchPlaceholder')
              : t('containers.compose.searchPlaceholder')
          }
          testID="containers-search"
          value={search}
        />

        <FilterChipRail
          onChange={setFilter}
          options={filterOptions}
          testID="containers-filter"
          value={filter}
        />

        {segment === 'containers' ? (
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('containers.counts', {
              running: counts?.running ?? 0,
              total: counts?.all ?? containers.length,
            })}
          </Text>
        ) : null}

        {error != null ? (
          <ErrorState
            message={
              error instanceof PanelRequestError ? error.panelError.message : t('containers.error')
            }
            onAction={() => {
              void onRefresh();
            }}
            actionLabel={t('containers.retry')}
            testID="containers-error"
            title={segment === 'containers' ? t('containers.error') : t('containers.compose.error')}
          />
        ) : null}

        {loading && error == null ? (
          <View style={{ gap: theme.spacing['3'] }} testID="containers-loading">
            <Skeleton height={168} radius={theme.radius.lg} />
            <Skeleton height={168} radius={theme.radius.lg} />
            <Skeleton height={168} radius={theme.radius.lg} />
          </View>
        ) : null}

        {loaded && shown.length === 0 ? (
          <EmptyState
            testID="containers-empty"
            title={segment === 'containers' ? t('containers.empty') : t('containers.compose.empty')}
          />
        ) : null}

        {segment === 'containers'
          ? filteredContainers.map((container) => (
              <ContainerCard
                container={container}
                key={container.id}
                onOpenActions={() => setActionTarget(container)}
                onPress={() => openDetail(container)}
                pending={pending?.name === container.name ? pending.action : null}
                testID={`container-card-${container.name}`}
              />
            ))
          : filteredProjects.map((project) => (
              <ComposeCard
                key={project.name}
                onPress={() =>
                  router.push({
                    pathname: '/(tabs)/containers/[kind]/[id]',
                    params: { id: project.name, kind: 'compose', serverId },
                  })
                }
                onOpenActions={() => setComposeActionTarget(project)}
                pending={composePending?.name === project.name}
                project={project}
                testID={`compose-card-${project.name}`}
              />
            ))}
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
          router.replace({ pathname: '/(tabs)/containers', params: { serverId: nextId } });
        }}
        onViewAll={() => {
          setSheetOpen(false);
          router.push('/servers');
        }}
        servers={serversQuery.data ?? []}
        visible={sheetOpen}
      />

      <ContainerActionSheet
        container={actionTarget}
        onAction={(action) => {
          if (actionTarget != null) {
            handleAction(actionTarget, action);
          }
        }}
        onClose={() => setActionTarget(null)}
        onLogs={() => {
          if (actionTarget != null) {
            openLogs(actionTarget);
          }
        }}
      />

      <ComposeActionSheet
        onAction={(action) => {
          if (composeActionTarget != null) {
            confirmComposeAction(composeActionTarget, action);
          }
        }}
        onClose={() => setComposeActionTarget(null)}
        onEditYaml={() => {
          if (composeActionTarget != null) {
            openComposeYaml(composeActionTarget);
          }
        }}
        onLogs={() => {
          if (composeActionTarget != null) {
            openComposeLogs(composeActionTarget);
          }
        }}
        project={composeActionTarget}
      />

      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
