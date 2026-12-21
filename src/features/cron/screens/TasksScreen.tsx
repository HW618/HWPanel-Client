import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { FeatureBackLink } from '@/core/navigation/FeatureBackLink';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Banner,
  EmptyState,
  ErrorState,
  FilterChipRail,
  IconButton,
  SearchPill,
  Skeleton,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { PlusIcon } from '@/core/ui/icons/PlusIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { ServerSwitchPill } from '@/features/servers/components/ServerSwitchPill';
import { SwitchServerSheet } from '@/features/servers/components/SwitchServerSheet';
import { setActiveServerId, useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { SERVERS_QUERY_KEY, listServers } from '@/features/servers/api/serverRegistry';

import {
  createRecentRecordWindow,
  cronKeys,
  deleteCronTask,
  fetchCronRecords,
  runCronTask,
  setCronEnabled,
  stopCronRecord,
} from '../api/cron';
import type { CronTask } from '../api/types';
import { CronTaskCard, type CronPendingAction } from '../components/CronTaskCard';
import { useCronFailure } from '../hooks/useCronFailure';
import { useCronTasks } from '../hooks/useCronTasks';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const FILTER_KEYS = {
  all: 'cron.filters.all',
  disabled: 'cron.filters.disabled',
  enabled: 'cron.filters.enabled',
  failed: 'cron.filters.failed',
  running: 'cron.filters.running',
} as const;

type Filter = keyof typeof FILTER_KEYS;

export function TasksScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();
  const queryClient = useQueryClient();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const [focused, setFocused] = useState(true);
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pending, setPending] = useState<{ action: CronPendingAction; id: number } | null>(null);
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

  const { listQuery, refresh, server, session, sessionQuery } = useCronTasks(
    serverId,
    focused,
    search,
  );

  const { failure } = useCronFailure(serverId, focused);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });

  const tasks = useMemo(() => listQuery.data ?? [], [listQuery.data]);
  const failedCount = useMemo(
    () => tasks.filter((task) => task.lastRecordStatus === 'Failed').length,
    [tasks],
  );
  const shown = useMemo(
    () =>
      tasks.filter((task) => {
        if (filter === 'running') {
          return task.running;
        }
        if (filter === 'enabled') {
          return task.enabled && !task.running;
        }
        if (filter === 'disabled') {
          return !task.enabled && !task.running;
        }
        if (filter === 'failed') {
          return task.lastRecordStatus === 'Failed';
        }
        return true;
      }),
    [filter, tasks],
  );

  const showToast = (message: string, tone: Tone) => setToast({ message, tone });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  const runTask = useCallback(
    async (task: CronTask) => {
      if (session == null || pending != null) {
        return;
      }
      setPending({ action: 'run', id: task.id });
      try {
        await runCronTask(session, task.id);
        showToast(t('cron.toast.runStarted'), 'success');
        await refresh();
        router.push({
          pathname: '/(tabs)/tasks/[taskId]',
          params: { serverId, taskId: String(task.id) },
        });
      } catch {
        showToast(t('cron.toast.failed'), 'danger');
      } finally {
        setPending(null);
      }
    },
    [pending, refresh, router, serverId, session, t],
  );

  const stopTask = useCallback(
    async (task: CronTask) => {
      if (session == null || pending != null) {
        return;
      }
      setPending({ action: 'stop', id: task.id });
      try {
        const records = await fetchCronRecords(session, task.id, createRecentRecordWindow());
        const running = records.find(
          (record) => record.status === 'Waiting' || record.status === 'Running',
        );
        if (running != null) {
          await stopCronRecord(session, running.id);
          showToast(t('cron.toast.stopped'), 'success');
        } else {
          showToast(t('cron.toast.failed'), 'danger');
        }
        await refresh();
      } catch {
        showToast(t('cron.toast.failed'), 'danger');
      } finally {
        setPending(null);
      }
    },
    [pending, refresh, session, t],
  );

  const toggleTask = useCallback(
    async (task: CronTask, enabled: boolean) => {
      if (session == null || pending != null || task.running) {
        return;
      }
      setPending({ action: 'toggle', id: task.id });
      const key = [...cronKeys.list(serverId), search];
      queryClient.setQueryData<CronTask[]>(key, (previous) =>
        (previous ?? []).map((item) =>
          item.id === task.id ? { ...item, enabled, status: enabled ? 'Enable' : 'Disable' } : item,
        ),
      );
      try {
        await setCronEnabled(session, task.id, enabled);
        showToast(t(enabled ? 'cron.toast.enabled' : 'cron.toast.disabled'), 'success');
      } catch {
        showToast(t('cron.toast.failed'), 'danger');
      } finally {
        setPending(null);
        await refresh();
      }
    },
    [pending, queryClient, refresh, search, serverId, session, t],
  );

  const confirmDelete = useCallback(
    (task: CronTask) => {
      if (pending != null) {
        return;
      }
      void confirm({
        cancelLabel: t('cron.confirm.cancel'),
        confirmLabel: t('cron.confirm.deleteConfirm'),
        description: t('cron.confirm.deleteBody', { name: task.name }),
        onConfirm: async () => {
          if (session == null) {
            throw new Error('no session');
          }
          if (pending != null) {
            return;
          }
          setPending({ action: 'delete', id: task.id });
          try {
            await deleteCronTask(session, task.id);
            showToast(t('cron.toast.deleted'), 'success');
            await refresh();
          } catch (error) {
            showToast(t('cron.toast.failed'), 'danger');
            throw error;
          } finally {
            setPending(null);
          }
        },
        title: t('cron.confirm.deleteTitle'),
        tone: 'danger',
      });
    },
    [confirm, pending, refresh, session, t],
  );

  const openDetail = (task: CronTask) => {
    router.push({
      pathname: '/(tabs)/tasks/[taskId]',
      params: { serverId, taskId: String(task.id) },
    });
  };

  const error = listQuery.error ?? sessionQuery.error;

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
        testID="tasks-scroll"
      >
        <FeatureBackLink pageId="tasks" testID="tasks-back-to-overview" />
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
            online={error == null}
            testID="pill-server-switch"
          />
          <View style={{ flex: 1 }} />
          <IconButton
            accessibilityLabel={t('cron.form.createTitle')}
            icon={
              <PlusIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.push({ pathname: '/(tabs)/tasks/new', params: { serverId } })}
            testID="tasks-create"
          />
          <IconButton
            accessibilityLabel={t('cron.refresh')}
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
            testID="tasks-refresh"
          />
        </View>

        <View style={{ gap: theme.spacing['1'] }}>
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('cron.title')}
          </Text>
          <Text
            style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
            testID="tasks-summary"
          >
            {t('cron.list.summary', { count: tasks.length, failed: failedCount })}
          </Text>
        </View>

        <SearchPill
          onChangeText={setSearchDraft}
          onSubmitEditing={() => setSearch(searchDraft.trim())}
          placeholder={t('cron.searchPlaceholder')}
          testID="tasks-search"
          value={searchDraft}
        />

        <FilterChipRail
          onChange={(value) => setFilter(value as Filter)}
          options={(Object.keys(FILTER_KEYS) as Filter[]).map((value) => ({
            label: t(FILTER_KEYS[value]),
            value,
          }))}
          testID="tasks-filter"
          value={filter}
        />

        {failure != null ? (
          <Banner
            actionLabel={t('cron.failure.action')}
            message={`${t('cron.failure.message', {
              name: failure.task.name,
              time: failure.task.lastRecordTime,
            })} · ${failure.record?.message ?? t('cron.failure.unknown')}`}
            onAction={() => {
              if (failure.record != null) {
                router.push({
                  pathname: '/(tabs)/tasks/[taskId]/records/[recordId]',
                  params: {
                    serverId,
                    taskId: String(failure.task.id),
                    recordId: String(failure.record.id),
                  },
                });
              } else {
                router.push({
                  pathname: '/(tabs)/tasks/[taskId]',
                  params: { serverId, taskId: String(failure.task.id) },
                });
              }
            }}
            testID="tasks-failure-banner"
            title={t('cron.failure.title')}
            tone="danger"
          />
        ) : null}

        {error != null ? (
          <ErrorState
            actionLabel={t('cron.retry')}
            message={
              error instanceof PanelRequestError ? error.panelError.message : t('cron.list.error')
            }
            onAction={() => {
              void onRefresh();
            }}
            testID="tasks-error"
            title={t('cron.list.error')}
          />
        ) : null}

        {listQuery.isPending && error == null ? (
          <View style={{ gap: theme.spacing['3'] }} testID="tasks-loading">
            <Skeleton height={168} radius={theme.radius.lg} />
            <Skeleton height={168} radius={theme.radius.lg} />
          </View>
        ) : null}

        {listQuery.isSuccess && shown.length === 0 ? (
          <EmptyState
            description={t('cron.list.emptyBody')}
            testID="tasks-empty"
            title={t('cron.list.emptyTitle')}
          />
        ) : null}

        {shown.map((task) => (
          <CronTaskCard
            key={task.id}
            onDelete={() => confirmDelete(task)}
            onEdit={() =>
              router.push({
                pathname: '/(tabs)/tasks/[taskId]/edit',
                params: { serverId, taskId: String(task.id) },
              })
            }
            onHistory={() => openDetail(task)}
            onRun={() => {
              void runTask(task);
            }}
            onSchedule={() =>
              router.push({
                pathname: '/(tabs)/tasks/[taskId]/schedule',
                params: { serverId, taskId: String(task.id) },
              })
            }
            onStop={() => {
              void stopTask(task);
            }}
            onToggle={(enabled) => {
              void toggleTask(task, enabled);
            }}
            pending={pending?.id === task.id ? pending.action : null}
            task={task}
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
          router.navigate({ pathname: '/(tabs)/tasks', params: { serverId: nextId } });
        }}
        onViewAll={() => {
          setSheetOpen(false);
          router.push('/servers');
        }}
        servers={serversQuery.data ?? []}
        visible={sheetOpen}
      />

      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
