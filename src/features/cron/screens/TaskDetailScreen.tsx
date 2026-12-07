import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CronTranslate } from '@/core/cron/humanize';
import { useTranslation } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { panelErrorMessage } from '@/core/errors/message';
import { cronRunStatus, cronStatus } from '@/core/status';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  LogStreamBox,
  Skeleton,
  StatusChip,
  Switch,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import { deleteCronTask, runCronTask, setCronEnabled, stopCronRecord } from '../api/cron';
import type { CronRecord, CronTask } from '../api/types';
import { cronTypeLabel, formatCronDuration, scheduleText } from '../labels';
import { canEditContent } from '../schedule';
import { useCronNextRun, useCronRecordLog, useCronRecords } from '../hooks/useCronRecords';
import { useCronTasks } from '../hooks/useCronTasks';

function paramOf(value: string | string[] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value;
  return first ?? '';
}

function runningRecordOf(records: CronRecord[]): CronRecord | undefined {
  return records.find((record) => record.status === 'Waiting' || record.status === 'Running');
}

export function TaskDetailScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    taskId?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const tr = t as unknown as CronTranslate;
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const cronjobId = Number(paramOf(params.taskId));
  const [focused, setFocused] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [follow, setFollow] = useState(true);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const {
    listQuery,
    refresh: refreshList,
    session,
    sessionQuery,
  } = useCronTasks(serverId, focused);
  const { records, recordsQuery } = useCronRecords(serverId, cronjobId, focused);

  const task = useMemo(
    () => listQuery.data?.find((item) => item.id === cronjobId) ?? null,
    [cronjobId, listQuery.data],
  );

  const { next } = useCronNextRun(serverId, task?.spec ?? '');

  useEffect(() => {
    if (records.length === 0) {
      return;
    }
    if (selectedId == null || !records.some((record) => record.id === selectedId)) {
      setSelectedId(records[0]!.id);
    }
  }, [records, selectedId]);

  const selected = records.find((record) => record.id === selectedId);
  const running = selected?.status === 'Waiting' || selected?.status === 'Running';
  const { logQuery, text } = useCronRecordLog(serverId, selectedId ?? 0, running === true);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const refresh = useCallback(async () => {
    await Promise.all([refreshList(), recordsQuery.refetch()]);
  }, [recordsQuery, refreshList]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  const runNow = async (cronTask: CronTask) => {
    if (session == null) {
      return;
    }
    setPending('run');
    try {
      await runCronTask(session, cronTask.id);
      setToast({ message: t('cron.toast.runStarted'), tone: 'success' });
      setSelectedId(null);
      await refresh();
    } catch (error) {
      setToast({ message: panelErrorMessage(error, t('cron.toast.failed')), tone: 'danger' });
    } finally {
      setPending(null);
    }
  };

  const stopNow = async () => {
    if (session == null) {
      return;
    }
    const target = running === true ? selected : runningRecordOf(records);
    if (target == null) {
      return;
    }
    setPending('stop');
    try {
      await stopCronRecord(session, target.id);
      setToast({ message: t('cron.toast.stopped'), tone: 'success' });
      await refresh();
    } catch (error) {
      setToast({ message: panelErrorMessage(error, t('cron.toast.failed')), tone: 'danger' });
    } finally {
      setPending(null);
    }
  };

  const toggleEnabled = async (enabled: boolean) => {
    if (session == null || task == null || task.running) {
      return;
    }
    setPending('toggle');
    try {
      await setCronEnabled(session, task.id, enabled);
      setToast({
        message: t(enabled ? 'cron.toast.enabled' : 'cron.toast.disabled'),
        tone: 'success',
      });
      await refreshList();
    } catch (error) {
      setToast({ message: panelErrorMessage(error, t('cron.toast.failed')), tone: 'danger' });
    } finally {
      setPending(null);
    }
  };

  const confirmDelete = () => {
    if (task == null) {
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
        setPending('delete');
        try {
          await deleteCronTask(session, task.id);
          setToast({ message: t('cron.toast.deleted'), tone: 'success' });
          router.back();
        } finally {
          setPending(null);
        }
      },
      title: t('cron.confirm.deleteTitle'),
      tone: 'danger',
    });
  };

  const copy = useCallback(() => {
    if (text.length > 0) {
      void Clipboard.setStringAsync(text);
    }
  }, [text]);

  const lines = useMemo(() => (text.length > 0 ? text.split('\n') : []), [text]);

  const error = listQuery.error ?? recordsQuery.error ?? sessionQuery.error;
  const loading = listQuery.isPending && error == null;
  const gone = listQuery.isSuccess && task == null;
  const status = task?.running
    ? { labelKey: 'running' as const, tone: 'warning' as const }
    : cronStatus(task?.status ?? '');
  const latestRunning = task?.running === true || runningRecordOf(records) != null;

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'],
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
        testID="task-detail-scroll"
      >
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['2'],
            minHeight: layoutConfig.touchTargetMin,
          }}
        >
          <IconButton
            accessibilityLabel={t('cron.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.lg}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
            testID="task-detail-back"
          />
          <View style={{ flex: 1 }} />
          <IconButton
            accessibilityLabel={t('cron.refresh')}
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
            testID="task-detail-refresh"
          />
        </View>

        {error != null ? (
          <ErrorState
            actionLabel={t('cron.retry')}
            message={
              error instanceof PanelRequestError ? error.panelError.message : t('cron.detail.error')
            }
            onAction={() => {
              void onRefresh();
            }}
            testID="task-detail-error"
            title={t('cron.detail.error')}
          />
        ) : null}

        {loading ? (
          <View style={{ gap: theme.spacing['3'] }} testID="task-detail-loading">
            <Skeleton height={180} radius={theme.radius.lg} />
            <Skeleton height={140} radius={theme.radius.lg} />
          </View>
        ) : null}

        {gone ? (
          <EmptyState
            description={t('cron.detail.goneBody')}
            testID="task-detail-gone"
            title={t('cron.detail.goneTitle')}
          />
        ) : null}

        {task != null ? (
          <>
            <Card testID="task-detail-header">
              <View style={{ gap: theme.spacing['2'] }}>
                <View
                  style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}
                >
                  <Text
                    numberOfLines={2}
                    style={{
                      ...textStyle(theme, 'navTitle'),
                      color: theme.color['text.primary'],
                      flex: 1,
                    }}
                  >
                    {task.name}
                  </Text>
                  <StatusChip
                    label={t(`status.cron.${status.labelKey}`)}
                    testID="task-detail-status"
                    tone={status.tone}
                  />
                </View>

                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {cronTypeLabel(task.type, tr)} · {scheduleText(task.spec, tr)}
                </Text>
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
                  {t('cron.detail.spec')}: {task.spec}
                </Text>
                {next.length > 0 ? (
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                    testID="task-next-run"
                  >
                    {t('cron.detail.next', { time: next })}
                  </Text>
                ) : null}

                <View
                  style={{
                    alignItems: 'center',
                    borderTopColor: theme.color['border.hairline'],
                    borderTopWidth: theme.borderWidth.hairline,
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: theme.spacing['2'],
                    paddingTop: theme.spacing['2'],
                  }}
                >
                  <Switch
                    accessibilityLabel={
                      task.enabled ? t('cron.list.disable') : t('cron.list.enable')
                    }
                    disabled={task.running || pending != null}
                    onValueChange={(enabled) => {
                      void toggleEnabled(enabled);
                    }}
                    testID="task-detail-switch"
                    value={task.enabled}
                  />
                  <Button
                    disabled={task.running || pending != null}
                    label={t('cron.actions.run')}
                    loading={pending === 'run'}
                    onPress={() => {
                      void runNow(task);
                    }}
                    testID="task-detail-run"
                    variant="secondary"
                  />
                  {latestRunning ? (
                    <Button
                      disabled={pending != null}
                      label={t('cron.actions.stop')}
                      loading={pending === 'stop'}
                      onPress={() => {
                        void stopNow();
                      }}
                      testID="task-detail-stop"
                      variant="warning"
                    />
                  ) : null}
                  <Button
                    disabled={pending != null}
                    label={t('cron.actions.delete')}
                    loading={pending === 'delete'}
                    onPress={confirmDelete}
                    testID="task-detail-delete"
                    variant="danger"
                  />
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing['2'] }}>
                  <Button
                    label={t('cron.schedule.title')}
                    onPress={() =>
                      router.push({
                        pathname: '/(tabs)/tasks/[taskId]/schedule',
                        params: { serverId, taskId: String(task.id) },
                      })
                    }
                    testID="task-detail-schedule"
                    variant="secondary"
                  />
                  {canEditContent(task.type) ? (
                    <Button
                      label={t('cron.form.editTitle')}
                      onPress={() =>
                        router.push({
                          pathname: '/(tabs)/tasks/[taskId]/edit',
                          params: { serverId, taskId: String(task.id) },
                        })
                      }
                      testID="task-detail-content"
                      variant="ghost"
                    />
                  ) : (
                    <Text
                      style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}
                      testID="task-detail-content-readonly"
                    >
                      {t('cron.schedule.readonly')}
                    </Text>
                  )}
                </View>
              </View>
            </Card>

            <Text
              style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}
            >
              {t('cron.detail.history')}
            </Text>

            {recordsQuery.isError ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.danger'] }}
                testID="task-records-error"
              >
                {t('cron.detail.historyError')}
              </Text>
            ) : null}

            {recordsQuery.isSuccess && records.length === 0 ? (
              <EmptyState testID="task-records-empty" title={t('cron.detail.historyEmpty')} />
            ) : null}

            {records.map((record) => {
              const recordStatus = cronRunStatus(record.status);
              const isSelected = record.id === selectedId;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  key={record.id}
                  onPress={() => setSelectedId(record.id)}
                  testID={`cron-record-${record.id}`}
                >
                  <Card
                    style={isSelected ? { borderColor: theme.color['brand.primary'] } : undefined}
                  >
                    <View
                      style={{
                        alignItems: 'center',
                        flexDirection: 'row',
                        gap: theme.spacing['2'],
                      }}
                    >
                      <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                        <Text
                          style={{
                            ...textStyle(theme, 'bodyMedium'),
                            color: theme.color['text.primary'],
                          }}
                        >
                          {record.startTime}
                        </Text>
                        <Text
                          style={{
                            ...textStyle(theme, 'caption'),
                            color: theme.color['text.muted'],
                          }}
                        >
                          {t('cron.detail.duration', {
                            duration:
                              record.intervalMs > 0
                                ? formatCronDuration(record.intervalMs, tr)
                                : t('cron.time.lessThanSecond'),
                          })}
                        </Text>
                      </View>
                      <StatusChip
                        label={t(`status.cronRun.${recordStatus.labelKey}`)}
                        tone={recordStatus.tone}
                      />
                    </View>
                  </Card>
                </Pressable>
              );
            })}

            <Text
              style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}
            >
              {t('cron.detail.log')}
              {selected != null ? ` · ${t('cron.detail.recordId', { id: selected.id })}` : ''}
            </Text>

            {logQuery.isError ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.danger'] }}
                testID="task-log-error"
              >
                {t('cron.detail.logFailed')}
              </Text>
            ) : null}

            {selected == null ? (
              <EmptyState testID="task-log-empty" title={t('cron.detail.historyEmpty')} />
            ) : (
              <LogStreamBox
                follow={follow}
                labels={{
                  copy: t('cron.detail.copy'),
                  follow: t('cron.detail.follow'),
                  searchPlaceholder: t('cron.detail.searchPlaceholder'),
                }}
                lines={lines}
                onCopy={copy}
                onSearchChange={setSearch}
                onToggleFollow={setFollow}
                search={search}
                testID="cron-log"
              />
            )}
            {selected != null && logQuery.isSuccess && lines.length === 0 ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                testID="task-log-empty-text"
              >
                {t('cron.detail.logEmpty')}
              </Text>
            ) : null}

            {selected != null ? (
              <Button
                fullWidth
                label={t('cron.detail.report')}
                onPress={() =>
                  router.push({
                    pathname: '/(tabs)/tasks/[taskId]/records/[recordId]',
                    params: {
                      serverId,
                      taskId: String(cronjobId),
                      recordId: String(selected.id),
                    },
                  })
                }
                testID="task-detail-report"
                variant="secondary"
              />
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
