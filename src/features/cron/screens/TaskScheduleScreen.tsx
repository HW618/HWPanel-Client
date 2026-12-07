import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CronTranslate } from '@/core/cron/humanize';
import { humanizeCron } from '@/core/cron/humanize';
import { panelErrorMessage } from '@/core/errors/message';
import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Banner,
  Button,
  Card,
  ErrorState,
  IconButton,
  Skeleton,
  Toast,
  textStyle,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { BACKUP_TARGETS_QUERY_KEY, fetchBackupTargets } from '../api/backups';
import { cronKeys, fetchCronTaskDetail, updateCronTask } from '../api/cron';
import type { CronTaskDetail } from '../api/types';
import { CronContentCard } from '../components/CronContentCard';
import { ScheduleEditor } from '../components/ScheduleEditor';
import { useCronNextRuns } from '../hooks/useCronRecords';
import {
  buildScheduleOnlyUpdate,
  buildScheduleSpec,
  changedFields,
  defaultScheduleDraft,
  parseSchedule,
  type ScheduleDraft,
} from '../schedule';

function paramOf(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export function TaskScheduleScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    taskId?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const tr = t as unknown as CronTranslate;
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const taskId = Number(paramOf(params.taskId));
  const { session } = useServerSession(serverId);

  const [draft, setDraft] = useState<ScheduleDraft>(defaultScheduleDraft);
  const [snapshot, setSnapshot] = useState<CronTaskDetail | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [pending, setPending] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [verifyFailed, setVerifyFailed] = useState(false);
  const [savedSpec, setSavedSpec] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  const detailQuery = useQuery({
    enabled: session != null && taskId > 0,
    queryKey: cronKeys.detail(serverId, taskId),
    queryFn: () => fetchCronTaskDetail(session!, taskId),
    retry: false,
    staleTime: 0,
  });

  const targetsQuery = useQuery({
    enabled: session != null,
    queryKey: [...BACKUP_TARGETS_QUERY_KEY, serverId],
    queryFn: () => fetchBackupTargets(session!),
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!initialized && detailQuery.data != null) {
      setSnapshot(detailQuery.data);
      setDraft(parseSchedule(detailQuery.data.spec));
      setInitialized(true);
    }
  }, [detailQuery.data, initialized]);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const built = buildScheduleSpec(draft);
  const nextSpec = built.ok ? built.value : '';
  const preview = useCronNextRuns(serverId, nextSpec, built.ok);
  const dirty = snapshot != null && built.ok && built.value !== snapshot.spec;
  const targetName =
    targetsQuery.data?.find((item) => item.id === snapshot?.downloadAccountID)?.name ?? '';

  const save = useCallback(async () => {
    if (session == null || snapshot == null || !built.ok || pending) {
      return;
    }
    setPending(true);
    setConflict(false);
    setProblem(null);
    setVerifyFailed(false);
    setSavedSpec(null);
    try {
      const fresh = await fetchCronTaskDetail(session, snapshot.id);
      if (fresh == null || changedFields(snapshot.raw, fresh.raw, ['spec']).length > 0) {
        setConflict(true);
        return;
      }
      const body = buildScheduleOnlyUpdate(fresh, built.value);
      if (!body.ok) {
        setProblem(body.error);
        return;
      }
      await updateCronTask(session, body.value);
      const after = await fetchCronTaskDetail(session, snapshot.id);
      if (after == null || changedFields(fresh.raw, after.raw, ['spec']).length > 0) {
        setVerifyFailed(true);
        await detailQuery.refetch();
        return;
      }
      setSnapshot(after);
      setDraft(parseSchedule(after.spec));
      setSavedSpec(after.spec);
      setToast({ message: t('cron.schedule.saved'), tone: 'success' });
      queryClient.setQueryData(cronKeys.detail(serverId, snapshot.id), after);
      await queryClient.invalidateQueries({ queryKey: cronKeys.list(serverId) });
    } catch (error) {
      setToast({ message: panelErrorMessage(error, t('cron.toast.failed')), tone: 'danger' });
    } finally {
      setPending(false);
    }
  }, [built, detailQuery, pending, queryClient, serverId, session, snapshot, t]);

  const error = detailQuery.error;
  const gone = detailQuery.isSuccess && detailQuery.data == null;
  const loading = detailQuery.isPending && error == null;

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        keyboardShouldPersistTaps="handled"
        testID="schedule-screen"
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
            testID="schedule-back"
          />
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('cron.schedule.title')}
          </Text>
        </View>

        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {t('cron.schedule.subtitle')}
        </Text>

        {error != null ? (
          <ErrorState
            actionLabel={t('cron.retry')}
            message={t('cron.detail.error')}
            onAction={() => {
              void detailQuery.refetch();
            }}
            testID="schedule-error"
            title={t('cron.detail.error')}
          />
        ) : null}

        {loading ? (
          <View style={{ gap: theme.spacing['3'] }} testID="schedule-loading">
            <Skeleton height={160} radius={theme.radius.lg} />
            <Skeleton height={220} radius={theme.radius.lg} />
          </View>
        ) : null}

        {gone ? (
          <ErrorState
            message={t('cron.detail.goneBody')}
            testID="schedule-gone"
            title={t('cron.detail.goneTitle')}
          />
        ) : null}

        {snapshot != null ? (
          <>
            <Text
              style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}
            >
              {t('cron.schedule.content')}
            </Text>
            <CronContentCard detail={snapshot} targetName={targetName} testID="schedule-content" />

            <Card testID="schedule-editor-card">
              <View style={{ gap: theme.spacing['3'] }}>
                <Text
                  style={{
                    ...textStyle(theme, 'cardTitle'),
                    color: theme.color['text.primary'],
                  }}
                >
                  {t('cron.schedule.mode')}
                </Text>
                <View style={{ gap: theme.spacing['1'] }}>
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                  >
                    {t('cron.schedule.current')}
                  </Text>
                  <Text
                    style={{
                      ...textStyle(theme, 'bodyMedium'),
                      color: theme.color['text.primary'],
                    }}
                    testID="schedule-current"
                  >
                    {humanizeCron(snapshot.spec, tr)} · {snapshot.spec}
                  </Text>
                </View>

                <ScheduleEditor
                  disabled={pending}
                  draft={draft}
                  error={built.ok ? problem : built.error}
                  onChange={(next) => {
                    setProblem(null);
                    setDraft(next);
                    setSavedSpec(null);
                  }}
                />

                <View style={{ gap: theme.spacing['1'] }} testID="schedule-next">
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                  >
                    {t('cron.schedule.preview')}
                  </Text>
                  {preview.next.length === 0 ? (
                    <Text
                      style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}
                    >
                      {t('cron.schedule.previewEmpty')}
                    </Text>
                  ) : (
                    preview.next.map((time) => (
                      <Text
                        key={time}
                        style={{
                          ...textStyle(theme, 'body'),
                          color: theme.color['text.secondary'],
                        }}
                      >
                        {time}
                      </Text>
                    ))
                  )}
                </View>

                {conflict ? (
                  <Banner
                    message={t('cron.schedule.conflictBody')}
                    testID="schedule-conflict"
                    title={t('cron.schedule.conflict')}
                    tone="danger"
                  />
                ) : null}

                {verifyFailed ? (
                  <Banner
                    message={t('cron.schedule.verifyFailed')}
                    testID="schedule-verify-failed"
                    tone="danger"
                  />
                ) : null}

                {savedSpec != null ? (
                  <Banner
                    message={
                      preview.next[0] != null
                        ? `${savedSpec} · ${t('cron.detail.next', { time: preview.next[0] })}`
                        : savedSpec
                    }
                    testID="schedule-saved"
                    tone="success"
                  />
                ) : null}

                <Button
                  disabled={!dirty || !built.ok || conflict || pending}
                  fullWidth
                  label={t('cron.schedule.save')}
                  loading={pending}
                  onPress={() => {
                    void save();
                  }}
                  testID="schedule-save"
                />

                {!dirty && built.ok && problem == null ? (
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}
                    testID="schedule-no-change"
                  >
                    {t('cron.schedule.noChange')}
                  </Text>
                ) : null}

                {problem != null ? (
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['status.dangerText'],
                    }}
                    testID="schedule-problem"
                  >
                    {t('cron.schedule.missing')}
                  </Text>
                ) : null}

                {savedSpec != null ? (
                  <Button
                    fullWidth
                    label={t('cron.schedule.backToTask')}
                    onPress={() => router.back()}
                    testID="schedule-done"
                    variant="secondary"
                  />
                ) : null}
              </View>
            </Card>
          </>
        ) : null}
      </ScrollView>

      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
