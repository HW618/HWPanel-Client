import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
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
  SegmentedControl,
  SelectField,
  Skeleton,
  TextField,
  Toast,
  textStyle,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { useServerSession } from '@/features/servers/hooks/useServerSession';
import { useWebsites } from '@/features/websites/hooks/useWebsites';

import { BACKUP_TARGETS_QUERY_KEY, fetchBackupTargets } from '../api/backups';
import {
  createCronTask,
  cronKeys,
  fetchCronTaskDetail,
  fetchCronTasks,
  updateCronTask,
} from '../api/cron';
import type { CronTaskDetail } from '../api/types';
import { ScheduleEditor, scheduleErrorText } from '../components/ScheduleEditor';
import { useCronNextRuns } from '../hooks/useCronRecords';
import {
  buildScheduleSpec,
  buildUrlContentUpdate,
  buildUrlCreateBody,
  buildWebsiteContentUpdate,
  buildWebsiteCreateBody,
  changedFields,
  defaultScheduleDraft,
  parseSchedule,
  type ScheduleDraft,
} from '../schedule';

function paramOf(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

type FormKind = 'curl' | 'website';

const CONTENT_KEYS: Record<FormKind, readonly string[]> = {
  curl: ['name', 'url', 'urlItems', 'timeout', 'retryTimes'],
  website: ['name', 'website', 'downloadAccountID', 'sourceAccountIDs', 'retainCopies'],
};

interface DiffRow {
  label: string;
  before: string;
  after: string;
}

export interface TaskFormScreenProps {
  mode: 'create' | 'edit';
}

export function TaskFormScreen({ mode }: TaskFormScreenProps) {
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

  const [kind, setKind] = useState<FormKind>('curl');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [timeout, setTimeoutText] = useState('30');
  const [retryTimes, setRetryTimes] = useState('0');
  const [website, setWebsite] = useState('');
  const [accountId, setAccountId] = useState('');
  const [retainCopies, setRetainCopies] = useState('2');
  const [draft, setDraft] = useState<ScheduleDraft>(defaultScheduleDraft);
  const [snapshot, setSnapshot] = useState<CronTaskDetail | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [verifyFailed, setVerifyFailed] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  const detailQuery = useQuery({
    enabled: mode === 'edit' && session != null && taskId > 0,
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

  const websites = useWebsites(serverId, session != null && kind === 'website');

  useEffect(() => {
    if (mode !== 'edit' || initialized || detailQuery.data == null) {
      return;
    }
    const detail = detailQuery.data;
    setSnapshot(detail);
    setKind(detail.type === 'website' ? 'website' : 'curl');
    setName(detail.name);
    setUrl(detail.url);
    setTimeoutText(String(detail.timeout));
    setRetryTimes(String(detail.retryTimes));
    setWebsite(detail.website);
    setAccountId(detail.downloadAccountID > 0 ? String(detail.downloadAccountID) : '');
    setRetainCopies(String(detail.retainCopies));
    setDraft(parseSchedule(detail.spec));
    setInitialized(true);
  }, [detailQuery.data, initialized, mode]);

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

  const accountOptions = useMemo(
    () =>
      (targetsQuery.data ?? []).map((target) => ({
        description: target.backupPath,
        label: target.name,
        value: String(target.id),
      })),
    [targetsQuery.data],
  );

  const siteOptions = useMemo(
    () =>
      websites.list.map((site) => ({
        description: site.sitePath,
        label: site.primaryDomain,
        value: site.primaryDomain,
      })),
    [websites.list],
  );

  const supportedType =
    mode === 'create' ||
    (snapshot != null && (snapshot.type === 'curl' || snapshot.type === 'website'));

  const buildBody = (): ReturnType<typeof buildUrlCreateBody> | null => {
    if (!built.ok) {
      setProblem(built.error);
      return null;
    }
    if (kind === 'curl') {
      const result = buildUrlCreateBody({ name, retryTimes, timeout, url }, built.value);
      if (!result.ok) {
        setProblem(result.error);
        return null;
      }
      return result;
    }
    const result = buildWebsiteCreateBody({ accountId, name, retainCopies, website }, built.value);
    if (!result.ok) {
      setProblem(result.error);
      return null;
    }
    return result;
  };

  const saveCreate = async () => {
    if (session == null) {
      return;
    }
    setProblem(null);
    setConflict(false);
    setVerifyFailed(false);
    const body = buildBody();
    if (body == null || !body.ok) {
      return;
    }
    setPending(true);
    try {
      await createCronTask(session, body.value);
      const expectedName = String(body.value.name);
      const expectedType = String(body.value.type);
      const tasks = await fetchCronTasks(session);
      const created = tasks
        .filter((task) => task.name === expectedName && task.type === expectedType)
        .sort((a, b) => b.id - a.id)[0];
      await queryClient.invalidateQueries({ queryKey: cronKeys.list(serverId) });
      if (created == null) {
        setToast({ message: t('cron.form.createdUnlocated'), tone: 'success' });
        router.replace({ pathname: '/(tabs)/tasks', params: { serverId } });
        return;
      }
      const detail = await fetchCronTaskDetail(session, created.id);
      if (detail == null) {
        setToast({ message: t('cron.form.createdUnlocated'), tone: 'success' });
        router.replace({ pathname: '/(tabs)/tasks', params: { serverId } });
        return;
      }
      const keys = CONTENT_KEYS[kind];
      const expected = Object.fromEntries(keys.map((key) => [key, body.value[key]]));
      const actual = Object.fromEntries(keys.map((key) => [key, detail.raw[key]]));
      if (changedFields(expected, actual).length > 0) {
        setVerifyFailed(true);
        setSnapshot(detail);
        return;
      }
      setToast({ message: t('cron.form.created'), tone: 'success' });
      queryClient.setQueryData(cronKeys.detail(serverId, created.id), detail);
      router.replace({
        pathname: '/(tabs)/tasks/[taskId]',
        params: { serverId, taskId: String(created.id) },
      });
    } catch (error) {
      setToast({ message: panelErrorMessage(error, t('cron.toast.failed')), tone: 'danger' });
    } finally {
      setPending(false);
    }
  };

  const saveEdit = async () => {
    if (session == null || snapshot == null) {
      return;
    }
    if (!built.ok) {
      setProblem(built.error);
      return;
    }
    setProblem(null);
    setConflict(false);
    setVerifyFailed(false);
    setPending(true);
    try {
      const fresh = await fetchCronTaskDetail(session, snapshot.id);
      if (fresh == null) {
        setConflict(true);
        return;
      }
      const allowed = CONTENT_KEYS[kind === 'website' ? 'website' : 'curl'];
      // `spec` is user-editable here, so an external change must still block.
      if (changedFields(snapshot.raw, fresh.raw, allowed).length > 0) {
        setConflict(true);
        return;
      }
      const body =
        kind === 'curl'
          ? buildUrlContentUpdate(fresh, { name, retryTimes, timeout, url }, built.value)
          : buildWebsiteContentUpdate(
              fresh,
              { accountId, name, retainCopies, website },
              built.value,
            );
      if (!body.ok) {
        setProblem(body.error);
        return;
      }
      await updateCronTask(session, body.value);
      const after = await fetchCronTaskDetail(session, fresh.id);
      // Our own write changes content + spec; anything else moving is a conflict.
      const verifyIgnore = [...allowed, 'spec'];
      if (after == null || changedFields(fresh.raw, after.raw, verifyIgnore).length > 0) {
        setVerifyFailed(true);
        await detailQuery.refetch();
        return;
      }
      setSnapshot(after);
      await queryClient.invalidateQueries({ queryKey: cronKeys.list(serverId) });
      queryClient.setQueryData(cronKeys.detail(serverId, fresh.id), after);
      setToast({ message: t('cron.form.saved'), tone: 'success' });
      router.back();
    } catch (error) {
      setToast({ message: panelErrorMessage(error, t('cron.toast.failed')), tone: 'danger' });
    } finally {
      setPending(false);
    }
  };

  const error = detailQuery.error;
  const gone = mode === 'edit' && detailQuery.isSuccess && detailQuery.data == null;
  const loading = mode === 'edit' && detailQuery.isPending && error == null;

  const diffRows = useMemo<DiffRow[]>(() => {
    if (mode === 'create') {
      const target =
        kind === 'curl'
          ? url.trim()
          : `${website} · ${targetsQuery.data?.find((item) => String(item.id) === accountId)?.name ?? accountId}`;
      return [
        { after: name, before: '', label: t('cron.form.name') },
        {
          after: built.ok ? humanizeCron(built.value, tr) : '',
          before: '',
          label: t('cron.schedule.mode'),
        },
        {
          after: target,
          before: '',
          label: kind === 'curl' ? t('cron.form.url') : t('cron.schedule.target'),
        },
      ];
    }
    if (snapshot == null) {
      return [];
    }
    if (kind === 'curl') {
      return [
        { after: name, before: snapshot.name, label: t('cron.form.name') },
        {
          after: humanizeCron(built.ok ? built.value : snapshot.spec, tr),
          before: humanizeCron(snapshot.spec, tr),
          label: t('cron.schedule.mode'),
        },
        { after: url, before: snapshot.url, label: t('cron.form.url') },
        { after: timeout, before: String(snapshot.timeout), label: t('cron.form.timeout') },
        {
          after: retryTimes,
          before: String(snapshot.retryTimes),
          label: t('cron.form.retry'),
        },
      ];
    }
    return [
      { after: name, before: snapshot.name, label: t('cron.form.name') },
      {
        after: humanizeCron(built.ok ? built.value : snapshot.spec, tr),
        before: humanizeCron(snapshot.spec, tr),
        label: t('cron.schedule.mode'),
      },
      { after: website, before: snapshot.website, label: t('cron.form.website') },
      {
        after: targetsQuery.data?.find((item) => String(item.id) === accountId)?.name ?? accountId,
        before:
          targetsQuery.data?.find((item) => item.id === snapshot.downloadAccountID)?.name ??
          String(snapshot.downloadAccountID),
        label: t('cron.form.account'),
      },
      {
        after: retainCopies,
        before: String(snapshot.retainCopies),
        label: t('cron.form.retain'),
      },
    ];
  }, [
    accountId,
    built,
    kind,
    mode,
    name,
    retainCopies,
    retryTimes,
    snapshot,
    t,
    targetsQuery.data,
    timeout,
    tr,
    url,
    website,
  ]);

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
        testID="task-form-screen"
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
            accessibilityLabel={t('cron.form.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.lg}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
            testID="task-form-back"
          />
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t(mode === 'create' ? 'cron.form.createTitle' : 'cron.form.editTitle')}
          </Text>
        </View>

        {error != null ? (
          <ErrorState
            actionLabel={t('cron.retry')}
            message={t('cron.detail.error')}
            onAction={() => {
              void detailQuery.refetch();
            }}
            testID="task-form-error"
            title={t('cron.detail.error')}
          />
        ) : null}

        {loading ? (
          <View style={{ gap: theme.spacing['3'] }} testID="task-form-loading">
            <Skeleton height={120} radius={theme.radius.lg} />
            <Skeleton height={220} radius={theme.radius.lg} />
          </View>
        ) : null}

        {gone ? (
          <ErrorState
            message={t('cron.detail.goneBody')}
            testID="task-form-gone"
            title={t('cron.detail.goneTitle')}
          />
        ) : null}

        {mode === 'edit' && snapshot != null && !supportedType ? (
          <ErrorState
            message={scheduleErrorText('unsupportedType', tr) ?? ''}
            testID="task-form-unsupported"
            title={t('cron.form.editTitle')}
          />
        ) : null}

        {supportedType && (mode === 'create' || snapshot != null) ? (
          <>
            <Card testID="task-form-fields">
              <View style={{ gap: theme.spacing['3'] }}>
                {mode === 'create' ? (
                  <View style={{ gap: theme.spacing['2'] }}>
                    <Text
                      style={{
                        ...textStyle(theme, 'caption'),
                        color: theme.color['text.secondary'],
                      }}
                    >
                      {t('cron.form.type')}
                    </Text>
                    <SegmentedControl
                      onChange={(value) => {
                        setProblem(null);
                        setKind(value as FormKind);
                      }}
                      options={[
                        { label: t('cron.form.types.url'), value: 'curl' },
                        { label: t('cron.form.types.website'), value: 'website' },
                      ]}
                      testID="task-form-type"
                      value={kind}
                    />
                  </View>
                ) : null}

                <TextField
                  editable={!pending}
                  label={t('cron.form.name')}
                  onChangeText={setName}
                  testID="task-form-name"
                  value={name}
                />

                {kind === 'curl' ? (
                  <>
                    <TextField
                      editable={!pending}
                      keyboardType="url"
                      label={t('cron.form.url')}
                      onChangeText={setUrl}
                      placeholder={t('cron.form.urlPlaceholder')}
                      testID="task-form-url"
                      value={url}
                    />
                    <Text
                      style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                      testID="task-form-method-note"
                    >
                      {t('cron.form.methodNote')}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
                      <TextField
                        editable={!pending}
                        keyboardType="number-pad"
                        label={t('cron.form.timeout')}
                        onChangeText={setTimeoutText}
                        style={{ flex: 1 }}
                        testID="task-form-timeout"
                        value={timeout}
                      />
                      <TextField
                        editable={!pending}
                        keyboardType="number-pad"
                        label={t('cron.form.retry')}
                        onChangeText={setRetryTimes}
                        style={{ flex: 1 }}
                        testID="task-form-retry"
                        value={retryTimes}
                      />
                    </View>
                  </>
                ) : (
                  <>
                    <SelectField
                      disabled={pending || siteOptions.length === 0}
                      hint={siteOptions.length === 0 ? t('cron.form.noSites') : undefined}
                      label={t('cron.form.website')}
                      onChange={setWebsite}
                      options={siteOptions}
                      placeholder={t('cron.form.websitePlaceholder')}
                      required
                      testID="task-form-website"
                      value={website}
                    />
                    <SelectField
                      disabled={pending}
                      hint={accountOptions.length === 0 ? t('cron.form.noTargets') : undefined}
                      label={t('cron.form.account')}
                      onChange={setAccountId}
                      options={accountOptions}
                      placeholder={t('cron.form.accountPlaceholder')}
                      required
                      testID="task-form-account"
                      value={accountId}
                    />
                    <TextField
                      editable={!pending}
                      keyboardType="number-pad"
                      label={t('cron.form.retain')}
                      onChangeText={setRetainCopies}
                      testID="task-form-retain"
                      value={retainCopies}
                    />
                  </>
                )}
              </View>
            </Card>

            <Card testID="task-form-schedule">
              <View style={{ gap: theme.spacing['3'] }}>
                <Text
                  style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
                >
                  {t('cron.schedule.mode')}
                </Text>
                <ScheduleEditor
                  disabled={pending}
                  draft={draft}
                  error={built.ok ? problem : built.error}
                  onChange={(next) => {
                    setProblem(null);
                    setDraft(next);
                  }}
                  testID="task-form-schedule-editor"
                />
                <View style={{ gap: theme.spacing['1'] }} testID="task-form-next">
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
              </View>
            </Card>

            <Card testID="task-form-diff">
              <View style={{ gap: theme.spacing['2'] }}>
                <Text
                  style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
                >
                  {t('cron.form.diff')}
                </Text>
                {diffRows.map((row) => (
                  <View
                    key={row.label}
                    style={{
                      borderTopColor: theme.color['border.hairline'],
                      borderTopWidth: theme.borderWidth.hairline,
                      gap: theme.spacing['1'],
                      paddingTop: theme.spacing['2'],
                    }}
                  >
                    <Text
                      style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                    >
                      {row.label}
                    </Text>
                    <Text
                      style={{
                        ...textStyle(theme, 'body'),
                        color: theme.color['text.primary'],
                      }}
                    >
                      {row.before.length > 0
                        ? `${row.before} → ${row.after.length > 0 ? row.after : '—'}`
                        : row.after}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>

            {conflict ? (
              <Banner message={t('cron.form.conflict')} testID="task-form-conflict" tone="danger" />
            ) : null}

            {verifyFailed ? (
              <Banner
                message={t('cron.form.verifyFailed')}
                testID="task-form-verify-failed"
                tone="danger"
              />
            ) : null}

            {problem != null ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
                testID="task-form-problem"
              >
                {scheduleErrorText(problem, tr)}
              </Text>
            ) : null}

            <Button
              disabled={pending}
              fullWidth
              label={t(mode === 'create' ? 'cron.form.createAction' : 'cron.form.saveAction')}
              loading={pending}
              onPress={() => {
                void (mode === 'create' ? saveCreate() : saveEdit());
              }}
              testID="task-form-save"
            />
          </>
        ) : null}
      </ScrollView>

      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
