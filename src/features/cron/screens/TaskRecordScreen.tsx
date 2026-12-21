import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CronTranslate } from '@/core/cron/humanize';
import { useTranslation } from '@/core/i18n';
import { cronRunStatus } from '@/core/status';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Banner,
  Button,
  Card,
  ErrorState,
  IconButton,
  KeyValueCard,
  LogStreamBox,
  Skeleton,
  StatusChip,
  Timeline,
  Toast,
  textStyle,
  type TimelineItem,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { cronKeys, fetchCronTaskDetail, runCronTask } from '../api/cron';
import type { CronRecord, CronTaskDetail } from '../api/types';
import { CronContentCard } from '../components/CronContentCard';
import { formatCronDuration } from '../labels';
import { useCronRecordLog, useCronRecords } from '../hooks/useCronRecords';

function paramOf(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

function isRunning(record: CronRecord | undefined): boolean {
  return record?.status === 'Waiting' || record?.status === 'Running';
}

export function TaskRecordScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    taskId?: string | string[];
    recordId?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const tr = t as unknown as CronTranslate;
  const insets = useSafeAreaInsets();

  const serverId = paramOf(params.serverId);
  const taskId = Number(paramOf(params.taskId));
  const recordId = Number(paramOf(params.recordId));
  const { session } = useServerSession(serverId);

  const [focused, setFocused] = useState(true);
  const [follow, setFollow] = useState(true);
  const [search, setSearch] = useState('');
  const [pending, setPending] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const { records, recordsQuery } = useCronRecords(serverId, taskId, focused);
  const record = records.find((item) => item.id === recordId);
  const running = isRunning(record);
  const { logQuery, text } = useCronRecordLog(serverId, recordId, running, focused);

  const detailQuery = useQuery({
    enabled: session != null && taskId > 0,
    queryKey: cronKeys.detail(serverId, taskId),
    queryFn: () => fetchCronTaskDetail(session!, taskId),
    retry: false,
    staleTime: 0,
  });

  const detail: CronTaskDetail | null = detailQuery.data ?? null;
  const status = cronRunStatus(record?.status ?? '');
  const lines = useMemo(() => (text.length > 0 ? text.split('\n') : []), [text]);

  const copy = useCallback(() => {
    if (text.length > 0) {
      void Clipboard.setStringAsync(text);
    }
  }, [text]);

  const timeline = useMemo<TimelineItem[]>(() => {
    const finished = record != null && !running;
    const failed = record?.status === 'Failed';
    return [
      { state: 'done', title: t('cron.report.timelineStarted'), description: record?.startTime },
      {
        description: record != null ? formatCronDuration(record.intervalMs, tr) : undefined,
        state: running ? 'active' : finished ? 'done' : 'pending',
        title: t('cron.report.timelineExecuted'),
      },
      {
        description: running ? t('cron.report.timelinePending') : t(`status.cronRun.${status.labelKey}`),
        state: failed ? 'error' : running ? 'pending' : finished ? 'done' : 'pending',
        title: t('cron.report.timelineFinished'),
      },
    ];
  }, [record, running, status.labelKey, t, tr]);

  const target =
    record?.targetPath ??
    (detail == null
      ? ''
      : detail.website ||
        detail.sourceDir ||
        detail.url ||
        (detail.dbName.length > 0 ? `${detail.dbType} / ${detail.dbName}` : ''));

  const notFound = recordsQuery.isSuccess && record == null && recordId > 0;
  const loadError = recordsQuery.isError;

  const rerun = async () => {
    if (session == null) {
      return;
    }
    setPending(true);
    try {
      await runCronTask(session, taskId);
      setToast({ message: t('cron.report.rerunStarted'), tone: 'success' });
      router.replace({
        pathname: '/(tabs)/tasks/[taskId]',
        params: { serverId, taskId: String(taskId) },
      });
    } catch {
      setToast({ message: t('cron.toast.failed'), tone: 'danger' });
    } finally {
      setPending(false);
    }
  };

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="task-record-screen"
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
            accessibilityLabel={t('cron.report.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.lg}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
            testID="task-record-back"
          />
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('cron.report.title')}
          </Text>
        </View>

        {loadError ? (
          <ErrorState
            actionLabel={t('cron.retry')}
            message={t('cron.report.loadError')}
            onAction={() => {
              void recordsQuery.refetch();
            }}
            testID="task-record-load-error"
            title={t('cron.report.loadError')}
          />
        ) : null}

        {recordsQuery.isPending ? (
          <View style={{ gap: theme.spacing['3'] }} testID="task-record-loading">
            <Skeleton height={160} radius={theme.radius.lg} />
            <Skeleton height={120} radius={theme.radius.lg} />
          </View>
        ) : null}

        {notFound ? (
          <ErrorState
            message={t('cron.report.notFoundBody')}
            testID="task-record-not-found"
            title={t('cron.report.notFound')}
          />
        ) : null}

        {record != null ? (
          <>
            <Card testID="task-record-header">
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
                    {detail?.name ?? t('cron.detail.title')}
                  </Text>
                  <StatusChip
                    label={t(`status.cronRun.${status.labelKey}`)}
                    testID="task-record-status"
                    tone={status.tone}
                  />
                </View>
                <KeyValueCard
                  rows={[
                    { label: t('cron.report.start'), value: record.startTime },
                    {
                      label: t('cron.report.duration'),
                      value: formatCronDuration(record.intervalMs, tr),
                    },
                    {
                      label: t('cron.detail.recordId', { id: record.id }),
                      value: record.status,
                    },
                    ...(target.length > 0
                      ? [{ label: t('cron.report.target'), mono: true, value: target }]
                      : []),
                    ...(record.taskId.length > 0
                      ? [
                          {
                            label: t('cron.report.taskId'),
                            mono: true,
                            value: record.taskId,
                          },
                        ]
                      : []),
                  ]}
                  testID="task-record-meta"
                />
              </View>
            </Card>

            {record.status === 'Failed' ? (
              <Banner
                message={record.message.length > 0 ? record.message : t('cron.failure.unknown')}
                testID="task-record-error"
                title={t('cron.report.error')}
                tone="danger"
              />
            ) : null}

            {record.status === 'Success' && (record.result.length > 0 || record.message.length > 0) ? (
              <Banner
                message={record.result.length > 0 ? record.result : record.message}
                testID="task-record-result"
                title={t('cron.report.result')}
                tone="success"
              />
            ) : null}

            <Card testID="task-record-timeline">
              <Timeline items={timeline} />
            </Card>

            {detail != null ? (
              <CronContentCard
                detail={detail}
                testID="task-record-content"
              />
            ) : detailQuery.isError ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
              >
                {t('cron.detail.error')}
              </Text>
            ) : null}

            <Text style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}>
              {t('cron.report.log')}
            </Text>

            {logQuery.isError ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
                testID="task-record-log-error"
              >
                {t('cron.detail.logFailed')}
              </Text>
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
                testID="task-record-log"
              />
            )}

            {logQuery.isSuccess && lines.length === 0 ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                testID="task-record-log-empty"
              >
                {t('cron.report.logEmpty')}
              </Text>
            ) : null}

            <Button
              disabled={pending}
              fullWidth
              label={t('cron.schedule.title')}
              onPress={() =>
                router.push({
                  pathname: '/(tabs)/tasks/[taskId]/schedule',
                  params: { serverId, taskId: String(taskId) },
                })
              }
              testID="task-record-schedule"
              variant="secondary"
            />

            {record.status === 'Failed' ? (
              <Button
                fullWidth
                label={t('cron.report.rerun')}
                loading={pending}
                onPress={() => {
                  void rerun();
                }}
                testID="task-record-rerun"
              />
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
