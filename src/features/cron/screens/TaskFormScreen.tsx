import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { setActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { useServerSession } from '@/features/servers/hooks/useServerSession';
import { useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  Checkbox,
  ErrorState,
  FeaturePageHeader,
  FilterChipRail,
  SegmentedControl,
  SelectField,
  Skeleton,
  Switch,
  TextField,
  Toast,
  textStyle,
  type Tone,
} from '@/core/ui';

import {
  createCronTask,
  cronKeys,
  fetchCronAlertChannels,
  fetchCronAppOptions,
  fetchCronBackupOptions,
  fetchCronContainerNames,
  fetchCronDatabaseOptions,
  fetchCronTaskDetail,
  fetchCronUsers,
  fetchCronWebsiteOptions,
  fetchNextRuns,
  updateCronTask,
} from '../api/cron';
import type {
  CronAlertChannel,
  CronAlertTrigger,
  CronBackupOption,
  CronEntityOption,
  CronTaskDetail,
  CronTaskDraft,
  CronType,
} from '../api/types';
import {
  DEFAULT_FRIENDLY_SCHEDULE,
  formatFriendlySchedule,
  parseFriendlySchedule,
  type FriendlySchedule,
  type FriendlyScheduleKind,
} from '../schedule';

const TYPES: readonly CronType[] = [
  'shell',
  'app',
  'website',
  'database',
  'directory',
  'log',
  'curl',
  'cutWebsiteLog',
  'clean',
  'snapshot',
  'ntp',
  'syncIpGroup',
  'cleanLog',
];

const TYPE_LABEL_KEYS = {
  shell: 'cron.types.shell',
  app: 'cron.types.app',
  website: 'cron.types.website',
  database: 'cron.types.database',
  directory: 'cron.types.directory',
  log: 'cron.types.log',
  curl: 'cron.types.curl',
  cutWebsiteLog: 'cron.types.cutWebsiteLog',
  clean: 'cron.types.clean',
  snapshot: 'cron.types.snapshot',
  ntp: 'cron.types.ntp',
  syncIpGroup: 'cron.types.syncIpGroup',
  cleanLog: 'cron.types.cleanLog',
} as const;

const BACKUP_TYPES: readonly CronType[] = [
  'app',
  'website',
  'database',
  'directory',
  'snapshot',
  'log',
];

const DATABASE_TYPES = [
  { label: 'MySQL', value: 'mysql' },
  { label: 'MySQL Cluster', value: 'mysql-cluster' },
  { label: 'MariaDB', value: 'mariadb' },
  { label: 'PostgreSQL', value: 'postgresql' },
  { label: 'PostgreSQL Cluster', value: 'postgresql-cluster' },
  { label: 'MongoDB', value: 'mongodb' },
] as const;

function isBackupType(type: CronType): boolean {
  return BACKUP_TYPES.includes(type);
}

const DEFAULT_DRAFT: CronTaskDraft = {
  alertCount: 3,
  alertMethods: [],
  alertTitle: '',
  alertTriggerMode: 'failed',
  appID: '',
  command: 'sh',
  containerName: '',
  dbName: '',
  dbType: 'mysql',
  downloadAccountID: 0,
  executor: 'bash',
  ignoreErr: false,
  isDir: true,
  name: '',
  retainCopies: 7,
  retryTimes: 3,
  scopes: ['website'],
  script: '',
  scriptID: 0,
  scriptMode: 'input',
  snapshotIgnoreAppIDs: [],
  snapshotWithImage: false,
  sourceAccountIDs: '',
  sourceDir: '',
  spec: '30 2 * * *',
  timeout: 3600,
  type: 'shell',
  urlItems: [],
  user: '',
  website: '',
};

function paramOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

function draftFromDetail(detail: CronTaskDetail): CronTaskDraft {
  return {
    alertCount: detail.alertCount > 0 ? detail.alertCount : 3,
    alertMethods: detail.alertMethods,
    alertTitle: detail.alertTitle,
    alertTriggerMode: detail.alertTriggerMode,
    appID: detail.appID,
    command: detail.command || 'sh',
    containerName: detail.containerName,
    dbName: detail.dbName,
    dbType: detail.dbType || 'mysql',
    downloadAccountID: detail.downloadAccountID,
    executor: detail.executor || 'bash',
    id: detail.id,
    ignoreErr: detail.ignoreErr,
    isDir: detail.isDir,
    name: detail.name,
    retainCopies: detail.retainCopies,
    retryTimes: detail.retryTimes,
    scopes: detail.scopes.length > 0 ? detail.scopes : ['website'],
    script: detail.script,
    scriptID: detail.scriptID,
    scriptMode: detail.scriptMode,
    snapshotIgnoreAppIDs: detail.snapshotIgnoreAppIDs,
    snapshotWithImage: detail.snapshotWithImage,
    sourceAccountIDs: detail.sourceAccountIDs,
    sourceDir: detail.sourceDir,
    spec: detail.spec,
    timeout: detail.timeout,
    type: detail.type,
    urlItems: detail.urlItems,
    user: detail.user,
    website: detail.website,
  };
}

function validCron(spec: string): boolean {
  return spec.trim().split(/\s+/).filter(Boolean).length === 5;
}

function integerInRange(value: string, min: number, max?: number): number | null {
  if (!/^\d+$/.test(value)) {
    return null;
  }
  const parsed = Number(value);
  return parsed >= min && (max == null || parsed <= max) ? parsed : null;
}

function selectedIds(value: string): string[] {
  return value.split(',').filter(Boolean);
}

function toggleSelection(value: string, id: string): string {
  const selected = selectedIds(value);
  if (id === 'all') {
    return selected.includes('all') ? '' : 'all';
  }
  if (selected.includes('all')) {
    return id;
  }
  return selected.includes(id)
    ? selected.filter((selectedId) => selectedId !== id).join(',')
    : [...selected, id].join(',');
}

export function TaskFormScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    taskId?: string | string[];
  }>();
  const serverId = paramOf(params.serverId);
  const taskId = Number(paramOf(params.taskId));
  const editing = Number.isFinite(taskId) && taskId > 0;
  const router = useRouter();
  const queryClient = useQueryClient();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { session, sessionQuery } = useServerSession(serverId);
  const [draft, setDraft] = useState<CronTaskDraft>({ ...DEFAULT_DRAFT });
  const [inContainer, setInContainer] = useState(false);
  const [hasAlert, setHasAlert] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);
  const [hydrated, setHydrated] = useState(!editing);
  const navigationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [scheduleMode, setScheduleMode] = useState<'friendly' | 'custom'>(
    parseFriendlySchedule(DEFAULT_DRAFT.spec) == null ? 'custom' : 'friendly',
  );

  useEffect(() => {
    if (serverId.length > 0) {
      setActiveServerId(serverId);
    }
  }, [serverId]);

  useEffect(
    () => () => {
      if (navigationTimerRef.current != null) {
        clearTimeout(navigationTimerRef.current);
      }
    },
    [],
  );

  const detailQuery = useQuery({
    enabled: editing && session != null,
    queryFn: () => fetchCronTaskDetail(session!, taskId),
    queryKey: cronKeys.detail(serverId, taskId),
    retry: false,
  });

  useEffect(() => {
    if (detailQuery.data != null && !hydrated) {
      setDraft(draftFromDetail(detailQuery.data));
      setInContainer(detailQuery.data.containerName.length > 0);
      setHasAlert(detailQuery.data.alertCount > 0);
      setScheduleMode(
        detailQuery.data.specCustom || parseFriendlySchedule(detailQuery.data.spec) == null
          ? 'custom'
          : 'friendly',
      );
      setHydrated(true);
    }
  }, [detailQuery.data, hydrated]);

  const containersQuery = useQuery({
    enabled: session != null && inContainer,
    queryFn: () => fetchCronContainerNames(session!),
    queryKey: cronKeys.containers(serverId),
    retry: false,
  });

  const usersQuery = useQuery({
    enabled: session != null && (!inContainer || draft.containerName.length > 0),
    queryFn: () => fetchCronUsers(session!, inContainer ? draft.containerName : ''),
    queryKey: cronKeys.users(serverId, inContainer ? draft.containerName : ''),
    retry: false,
  });

  const alertsQuery = useQuery({
    enabled: session != null && hasAlert,
    queryFn: () => fetchCronAlertChannels(session!),
    queryKey: cronKeys.alerts(serverId),
    retry: false,
  });

  const backupsQuery = useQuery({
    enabled: session != null && isBackupType(draft.type),
    queryFn: () => fetchCronBackupOptions(session!),
    queryKey: cronKeys.backups(serverId),
    retry: false,
  });

  const websitesQuery = useQuery({
    enabled: session != null && (draft.type === 'website' || draft.type === 'cutWebsiteLog'),
    queryFn: () => fetchCronWebsiteOptions(session!),
    queryKey: cronKeys.websites(serverId),
    retry: false,
  });

  const appsQuery = useQuery({
    enabled: session != null && draft.type === 'app',
    queryFn: () => fetchCronAppOptions(session!),
    queryKey: cronKeys.apps(serverId),
    retry: false,
  });

  const databasesQuery = useQuery({
    enabled: session != null && draft.type === 'database' && draft.dbType.length > 0,
    queryFn: () => fetchCronDatabaseOptions(session!, draft.dbType),
    queryKey: cronKeys.databases(serverId, draft.dbType),
    retry: false,
  });

  const nextQuery = useQuery({
    enabled: session != null && validCron(draft.spec),
    queryFn: () => fetchNextRuns(session!, draft.spec.trim()),
    queryKey: cronKeys.next(serverId, draft.spec.trim()),
    retry: false,
  });

  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);
  const channels = alertsQuery.data ?? [];
  const backupOptions = (backupsQuery.data ?? []).filter((option) => option.id > 0);
  const containerNames = containersQuery.data ?? [];
  const detailsError = detailQuery.error ?? sessionQuery.error;
  const friendlySchedule = parseFriendlySchedule(draft.spec) ?? DEFAULT_FRIENDLY_SCHEDULE;

  useEffect(() => {
    if (draft.user.length > 0 || users.length === 0) {
      return;
    }
    setDraft((current) =>
      current.user.length === 0 ? { ...current, user: users[0] ?? '' } : current,
    );
  }, [draft.user.length, users]);

  const update = <K extends keyof CronTaskDraft>(key: K, value: CronTaskDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[String(key)];
      return next;
    });
  };

  const toggleAlertMethod = (channel: CronAlertChannel) => {
    const raw = String(channel.id);
    update(
      'alertMethods',
      draft.alertMethods.includes(raw)
        ? draft.alertMethods.filter((method) => method !== raw)
        : [...draft.alertMethods, raw],
    );
  };

  const toggleBackupOption = (option: CronBackupOption) => {
    setDraft((current) => {
      const currentIds = current.sourceAccountIDs.split(',').filter(Boolean);
      const selected = currentIds.includes(String(option.id));
      const nextIds = selected
        ? currentIds.filter((id) => id !== String(option.id))
        : [...currentIds, String(option.id)];
      const nextDownload =
        selected && current.downloadAccountID === option.id
          ? Number(nextIds[0] ?? 0)
          : current.downloadAccountID === 0
            ? option.id
            : current.downloadAccountID;
      return {
        ...current,
        downloadAccountID: nextDownload,
        sourceAccountIDs: nextIds.join(','),
      };
    });
    setErrors((current) => {
      const next = { ...current };
      delete next.sourceAccountIDs;
      delete next.downloadAccountID;
      return next;
    });
  };

  const updateFriendlySchedule = (patch: Partial<FriendlySchedule>) => {
    const next = { ...friendlySchedule, ...patch };
    update('spec', formatFriendlySchedule(next));
  };

  const save = async () => {
    if (session == null) {
      return;
    }
    const nextErrors: Record<string, string> = {};
    if (draft.name.trim().length === 0 || draft.name.trim().length > 64) {
      nextErrors.name = t('cron.form.errors.name');
    }
    if (!validCron(draft.spec)) {
      nextErrors.spec = t('cron.form.errors.spec');
    }
    if (draft.type === 'shell' && draft.script.trim().length === 0) {
      nextErrors.script = t('cron.form.errors.script');
    }
    if (
      (draft.type === 'website' || draft.type === 'cutWebsiteLog') &&
      draft.website.trim().length === 0
    ) {
      nextErrors.website = t('cron.form.errors.website');
    }
    if (draft.type === 'app' && draft.appID.trim().length === 0) {
      nextErrors.appID = t('cron.form.errors.app');
    }
    if (draft.type === 'database' && draft.dbName.trim().length === 0) {
      nextErrors.dbName = t('cron.form.errors.database');
    }
    if (
      (draft.type === 'directory' || draft.type === 'log') &&
      draft.sourceDir.trim().length === 0
    ) {
      nextErrors.sourceDir = t('cron.form.errors.sourceDir');
    }
    if (inContainer && draft.containerName.trim().length === 0) {
      nextErrors.containerName = t('cron.form.errors.container');
    }
    if (draft.user.trim().length === 0) {
      nextErrors.user = t('cron.form.errors.user');
    }
    const retry = integerInRange(String(draft.retryTimes), 0);
    if (retry == null) {
      nextErrors.retryTimes = t('cron.form.errors.retry');
    }
    if (integerInRange(String(draft.timeout), 1) == null) {
      nextErrors.timeout = t('cron.form.errors.timeout');
    }
    if (integerInRange(String(draft.retainCopies), 1) == null) {
      nextErrors.retainCopies = t('cron.form.errors.retainCopies');
    }
    if (hasAlert && integerInRange(String(draft.alertCount), 1, 30) == null) {
      nextErrors.alertCount = t('cron.form.errors.alertCount');
    }
    if (hasAlert && draft.alertMethods.length === 0) {
      nextErrors.alertMethods = t('cron.form.errors.alertChannels');
    }
    const sourceAccountIDs = draft.sourceAccountIDs.split(',').filter(Boolean);
    if (isBackupType(draft.type) && sourceAccountIDs.length === 0) {
      nextErrors.sourceAccountIDs = t('cron.form.errors.sourceAccounts');
    }
    if (isBackupType(draft.type) && !sourceAccountIDs.includes(String(draft.downloadAccountID))) {
      nextErrors.downloadAccountID = t('cron.form.errors.downloadAccount');
    }
    if (draft.type === 'curl' && draft.urlItems.every((item) => item.url.trim().length === 0)) {
      nextErrors.urlItems = t('cron.form.errors.urls');
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    const payload: CronTaskDraft = {
      ...draft,
      alertCount: hasAlert ? draft.alertCount : 0,
      alertTitle: hasAlert
        ? draft.alertTitle || `${t(`cron.types.${draft.type}`)} · ${draft.name.trim()}`
        : '',
      command: inContainer ? draft.command || 'sh' : draft.command,
      containerName: inContainer ? draft.containerName.trim() : '',
      retryTimes: retry!,
    };
    try {
      if (editing) {
        await updateCronTask(session, payload);
      } else {
        await createCronTask(session, payload);
      }
      await queryClient.invalidateQueries({ queryKey: cronKeys.list(serverId) });
      setToast({
        message: t(editing ? 'cron.form.toast.updated' : 'cron.form.toast.created'),
        tone: 'success',
      });
      navigationTimerRef.current = setTimeout(() => {
        navigationTimerRef.current = null;
        router.back();
      }, 400);
    } catch (error) {
      setErrors({
        submit:
          error instanceof PanelRequestError
            ? error.panelError.message
            : t('cron.form.toast.failed'),
      });
    } finally {
      setSaving(false);
    }
  };

  const typeOptions = useMemo(
    () => TYPES.map((value) => ({ label: t(TYPE_LABEL_KEYS[value]), value })),
    [t],
  );
  const scheduleKindOptions = [
    { label: t('cron.form.scheduleKinds.hourly'), value: 'hourly' },
    { label: t('cron.form.scheduleKinds.daily'), value: 'daily' },
    { label: t('cron.form.scheduleKinds.weekly'), value: 'weekly' },
    { label: t('cron.form.scheduleKinds.monthly'), value: 'monthly' },
  ] as const;
  const minuteValues = Array.from(
    new Set([...[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55], friendlySchedule.minute]),
  ).sort((left, right) => left - right);
  const minuteOptions = minuteValues.map((value) => ({
    label: String(value).padStart(2, '0'),
    value: String(value),
  }));
  const hourOptions = Array.from({ length: 24 }, (_, value) => ({
    label: String(value).padStart(2, '0'),
    value: String(value),
  }));
  const weekdayLabelKeys = [
    'cron.form.weekdays.sunday',
    'cron.form.weekdays.monday',
    'cron.form.weekdays.tuesday',
    'cron.form.weekdays.wednesday',
    'cron.form.weekdays.thursday',
    'cron.form.weekdays.friday',
    'cron.form.weekdays.saturday',
  ] as const;
  const weekdayOptions = weekdayLabelKeys.map((label, value) => ({
    label: t(label),
    value: String(value),
  }));
  const dayOptions = Array.from({ length: 31 }, (_, index) => {
    const value = String(index + 1);
    return { label: t('cron.form.monthDay', { day: value }), value };
  });

  return (
    <ScrollView
      contentContainerStyle={{
        gap: theme.spacing.cardGap,
        paddingBottom: insets.bottom + theme.spacing['8'],
        paddingHorizontal: theme.spacing.pageHorizontal,
        paddingTop: insets.top + theme.spacing['3'],
      }}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}
      testID="task-form-scroll"
    >
      <FeaturePageHeader
        onBack={() => router.back()}
        subtitle={t('cron.title')}
        title={t(editing ? 'cron.form.editTitle' : 'cron.form.createTitle')}
      />

      {detailsError != null ? (
        <ErrorState
          actionLabel={t('cron.retry')}
          message={
            detailsError instanceof PanelRequestError
              ? detailsError.panelError.message
              : t('cron.detail.error')
          }
          onAction={() => void detailQuery.refetch()}
          title={t('cron.detail.error')}
        />
      ) : null}
      {!hydrated && detailQuery.isPending ? (
        <Skeleton height={420} radius={theme.radius.lg} />
      ) : null}

      {hydrated ? (
        <>
          <Card>
            <View style={{ gap: theme.spacing['4'] }}>
              <TextField
                error={errors.name}
                label={t('cron.form.name')}
                maxLength={64}
                onChangeText={(value) => update('name', value)}
                placeholder={t('cron.form.namePlaceholder')}
                testID="cron-task-name"
                value={draft.name}
              />
              <View style={{ gap: theme.spacing['2'] }}>
                <Text
                  style={{ ...textStyle(theme, 'caption'), color: theme.color['text.secondary'] }}
                >
                  {t('cron.form.type')}
                </Text>
                <FilterChipRail
                  onChange={(value) => update('type', value as CronType)}
                  options={typeOptions}
                  testID="cron-task-type"
                  value={draft.type}
                />
              </View>
              <View style={{ gap: theme.spacing['3'] }}>
                <SegmentedControl
                  onChange={(value) => {
                    const nextMode = value === 'friendly' ? 'friendly' : 'custom';
                    setScheduleMode(nextMode);
                    if (nextMode === 'friendly' && parseFriendlySchedule(draft.spec) == null) {
                      update('spec', formatFriendlySchedule(DEFAULT_FRIENDLY_SCHEDULE));
                    }
                  }}
                  options={[
                    { label: t('cron.form.scheduleFriendly'), value: 'friendly' },
                    { label: t('cron.form.scheduleCustom'), value: 'custom' },
                  ]}
                  testID="cron-task-schedule-mode"
                  value={scheduleMode}
                />
                {scheduleMode === 'friendly' ? (
                  <View style={{ gap: theme.spacing['3'] }} testID="cron-friendly-schedule">
                    <FilterChipRail
                      onChange={(value) =>
                        updateFriendlySchedule({ kind: value as FriendlyScheduleKind })
                      }
                      options={scheduleKindOptions}
                      testID="cron-task-schedule-kind"
                      value={friendlySchedule.kind}
                    />
                    {friendlySchedule.kind !== 'hourly' ? (
                      <SelectField
                        label={t('cron.form.scheduleHour')}
                        onChange={(value) => updateFriendlySchedule({ hour: Number(value) })}
                        options={hourOptions}
                        testID="cron-task-schedule-hour"
                        value={String(friendlySchedule.hour)}
                      />
                    ) : null}
                    <SelectField
                      label={t('cron.form.scheduleMinute')}
                      onChange={(value) => updateFriendlySchedule({ minute: Number(value) })}
                      options={minuteOptions}
                      testID="cron-task-schedule-minute"
                      value={String(friendlySchedule.minute)}
                    />
                    {friendlySchedule.kind === 'weekly' ? (
                      <SelectField
                        label={t('cron.form.scheduleWeekday')}
                        onChange={(value) => updateFriendlySchedule({ weekday: Number(value) })}
                        options={weekdayOptions}
                        testID="cron-task-schedule-weekday"
                        value={String(friendlySchedule.weekday)}
                      />
                    ) : null}
                    {friendlySchedule.kind === 'monthly' ? (
                      <SelectField
                        label={t('cron.form.scheduleDay')}
                        onChange={(value) => updateFriendlySchedule({ day: Number(value) })}
                        options={dayOptions}
                        testID="cron-task-schedule-day"
                        value={String(friendlySchedule.day)}
                      />
                    ) : null}
                  </View>
                ) : (
                  <TextField
                    error={errors.spec}
                    label={t('cron.form.spec')}
                    monospace
                    onChangeText={(value) => update('spec', value)}
                    placeholder={t('cron.form.specPlaceholder')}
                    testID="cron-task-spec"
                    value={draft.spec}
                  />
                )}
                <Text
                  style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                  testID="cron-schedule-preview"
                >
                  {errors.spec
                    ? errors.spec
                    : nextQuery.data?.length
                      ? `${t('cron.form.schedulePreview')}: ${nextQuery.data.slice(0, 3).join(' · ')}`
                      : `${t('cron.form.generatedCron')}: ${draft.spec}`}
                </Text>
              </View>
            </View>
          </Card>

          <Card>
            <View style={{ gap: theme.spacing['3'] }}>
              <Text
                style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
              >
                {t('cron.form.execution')}
              </Text>
              <SegmentedControl
                onChange={(value) => {
                  const next = value === 'container';
                  setInContainer(next);
                  update('containerName', next ? draft.containerName : '');
                  update('user', '');
                }}
                options={[
                  { label: t('cron.form.host'), value: 'host' },
                  { label: t('cron.form.container'), value: 'container' },
                ]}
                testID="cron-task-location"
                value={inContainer ? 'container' : 'host'}
              />
              {inContainer ? (
                <>
                  {containerNames.length > 0 ? (
                    <FilterChipRail
                      onChange={(value) => {
                        update('containerName', value);
                        update('user', '');
                      }}
                      options={containerNames.map((name) => ({ label: name, value: name }))}
                      testID="cron-task-containers"
                      value={draft.containerName}
                    />
                  ) : null}
                  <TextField
                    error={errors.containerName}
                    label={t('cron.form.containerName')}
                    onChangeText={(value) => {
                      update('containerName', value);
                      update('user', '');
                    }}
                    placeholder={t('cron.form.containerPlaceholder')}
                    testID="cron-task-container"
                    value={draft.containerName}
                  />
                </>
              ) : null}
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['text.secondary'] }}
              >
                {t(inContainer ? 'cron.form.containerUser' : 'cron.form.hostUser')}
              </Text>
              <SelectField
                disabled={
                  (inContainer && draft.containerName.length === 0) ||
                  usersQuery.isLoading ||
                  users.length === 0
                }
                error={errors.user}
                hint={
                  inContainer && draft.containerName.length === 0
                    ? t('cron.form.selectContainerFirst')
                    : usersQuery.isLoading
                      ? t('cron.form.userLoading')
                      : !usersQuery.isPending && users.length === 0
                        ? t('cron.form.noUsers')
                        : undefined
                }
                label={t('cron.form.user')}
                onChange={(value) => update('user', value)}
                options={users.map((user) => ({ label: user, value: user }))}
                placeholder={t('cron.form.userPlaceholder')}
                testID="cron-task-user"
                value={draft.user}
              />
            </View>
          </Card>

          <TypeSpecificFields
            appOptions={appsQuery.data ?? []}
            appOptionsFailed={appsQuery.isError}
            appOptionsPending={appsQuery.isPending}
            databaseOptions={databasesQuery.data ?? []}
            databaseOptionsFailed={databasesQuery.isError}
            databaseOptionsPending={databasesQuery.isPending}
            draft={draft}
            errors={errors}
            onUpdate={update}
            websiteOptions={websitesQuery.data ?? []}
            websiteOptionsFailed={websitesQuery.isError}
            websiteOptionsPending={websitesQuery.isPending}
          />

          {isBackupType(draft.type) ? (
            <Card>
              <View style={{ gap: theme.spacing['3'] }}>
                <Text
                  style={{
                    ...textStyle(theme, 'cardTitle'),
                    color: theme.color['text.primary'],
                  }}
                >
                  {t('cron.form.backupTargets')}
                </Text>
                <Text
                  style={{
                    ...textStyle(theme, 'caption'),
                    color: theme.color['text.muted'],
                  }}
                >
                  {t('cron.form.backupTargetsHelp')}
                </Text>
                {backupsQuery.isPending ? (
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['text.muted'],
                    }}
                  >
                    {t('cron.form.backupTargetsLoading')}
                  </Text>
                ) : null}
                {backupsQuery.error != null ? (
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['status.dangerText'],
                    }}
                  >
                    {t('cron.form.backupTargetsFailed')}
                  </Text>
                ) : null}
                {backupOptions.length === 0 &&
                !backupsQuery.isPending &&
                backupsQuery.error == null ? (
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['text.muted'],
                    }}
                  >
                    {t('cron.form.backupTargetsEmpty')}
                  </Text>
                ) : null}
                {backupOptions.map((option) => (
                  <Checkbox
                    checked={draft.sourceAccountIDs
                      .split(',')
                      .filter(Boolean)
                      .includes(String(option.id))}
                    key={option.id}
                    label={`${option.name}${option.type ? ` · ${option.type}` : ''}`}
                    onChange={() => toggleBackupOption(option)}
                    testID={`cron-task-backup-${option.id}`}
                  />
                ))}
                {errors.sourceAccountIDs ? (
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['status.dangerText'],
                    }}
                  >
                    {errors.sourceAccountIDs}
                  </Text>
                ) : null}
                {backupOptions.length > 0 ? (
                  <View style={{ gap: theme.spacing['2'] }}>
                    <Text
                      style={{
                        ...textStyle(theme, 'caption'),
                        color: theme.color['text.secondary'],
                      }}
                    >
                      {t('cron.form.downloadAccount')}
                    </Text>
                    <FilterChipRail
                      onChange={(value) => update('downloadAccountID', Number(value))}
                      options={backupOptions
                        .filter((option) =>
                          draft.sourceAccountIDs
                            .split(',')
                            .filter(Boolean)
                            .includes(String(option.id)),
                        )
                        .map((option) => ({ label: option.name, value: String(option.id) }))}
                      testID="cron-task-download-account"
                      value={
                        draft.downloadAccountID === 0 ? undefined : String(draft.downloadAccountID)
                      }
                    />
                    {errors.downloadAccountID ? (
                      <Text
                        style={{
                          ...textStyle(theme, 'caption'),
                          color: theme.color['status.dangerText'],
                        }}
                      >
                        {errors.downloadAccountID}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </Card>
          ) : null}

          <Card>
            <View style={{ gap: theme.spacing['3'] }}>
              <TextField
                error={errors.timeout}
                hint={t('cron.form.timeoutHelp')}
                keyboardType="number-pad"
                label={t('cron.form.timeout')}
                onChangeText={(value) => update('timeout', Number(value) || 0)}
                testID="cron-task-timeout"
                value={String(draft.timeout)}
              />
              <TextField
                error={errors.retainCopies}
                hint={t('cron.form.retainCopiesHelp')}
                keyboardType="number-pad"
                label={t('cron.form.retainCopies')}
                onChangeText={(value) => update('retainCopies', Number(value) || 0)}
                testID="cron-task-retain-copies"
                value={String(draft.retainCopies)}
              />
              <TextField
                error={errors.retryTimes}
                hint={t('cron.form.retryHelp')}
                keyboardType="number-pad"
                label={t('cron.form.retryLabel')}
                onChangeText={(value) => update('retryTimes', Number(value) || 0)}
                testID="cron-task-retry"
                value={String(draft.retryTimes)}
              />
              {draft.type === 'app' || draft.type === 'website' || draft.type === 'database' ? (
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing['3'],
                  }}
                >
                  <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                    <Text
                      style={{
                        ...textStyle(theme, 'bodyMedium'),
                        color: theme.color['text.primary'],
                      }}
                    >
                      {t('cron.form.ignoreErr')}
                    </Text>
                    <Text
                      style={{
                        ...textStyle(theme, 'caption'),
                        color: theme.color['text.muted'],
                      }}
                    >
                      {t('cron.form.ignoreErrHelp')}
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel={t('cron.form.ignoreErr')}
                    onValueChange={(value) => update('ignoreErr', value)}
                    testID="cron-task-ignore-error"
                    value={draft.ignoreErr}
                  />
                </View>
              ) : null}
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  gap: theme.spacing['3'],
                }}
              >
                <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                  <Text
                    style={{
                      ...textStyle(theme, 'bodyMedium'),
                      color: theme.color['text.primary'],
                    }}
                  >
                    {t('cron.form.alert')}
                  </Text>
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                  >
                    {t('cron.form.alertHelp')}
                  </Text>
                </View>
                <Switch
                  accessibilityLabel={t('cron.form.alert')}
                  onValueChange={setHasAlert}
                  testID="cron-task-alert"
                  value={hasAlert}
                />
              </View>
              {hasAlert ? (
                <>
                  <SegmentedControl
                    onChange={(value) => update('alertTriggerMode', value as CronAlertTrigger)}
                    options={[
                      { label: t('cron.form.alertTriggerFailed'), value: 'failed' },
                      { label: t('cron.form.alertTriggerSuccess'), value: 'success' },
                      { label: t('cron.form.alertTriggerBoth'), value: 'both' },
                    ]}
                    testID="cron-task-alert-trigger"
                    value={draft.alertTriggerMode}
                  />
                  <TextField
                    error={errors.alertCount}
                    hint={t('cron.form.alertCountHelp')}
                    keyboardType="number-pad"
                    label={t('cron.form.alertCount')}
                    onChangeText={(value) => update('alertCount', Number(value) || 0)}
                    testID="cron-task-alert-count"
                    value={String(draft.alertCount)}
                  />
                  <View style={{ gap: theme.spacing['1'] }}>
                    <Text
                      style={{
                        ...textStyle(theme, 'caption'),
                        color: theme.color['text.secondary'],
                      }}
                    >
                      {t('cron.form.alertChannels')}
                    </Text>
                    {alertsQuery.isPending ? (
                      <Text
                        style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                      >
                        {t('cron.form.userLoading')}
                      </Text>
                    ) : null}
                    {channels.length === 0 && !alertsQuery.isPending ? (
                      <Text
                        style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                      >
                        {t('cron.form.alertChannelsEmpty')}
                      </Text>
                    ) : null}
                    {channels.map((channel) => (
                      <Checkbox
                        checked={draft.alertMethods.includes(String(channel.id))}
                        key={channel.id}
                        label={`${channel.type} · ${channel.name}`}
                        onChange={() => toggleAlertMethod(channel)}
                        testID={`cron-task-alert-channel-${channel.id}`}
                      />
                    ))}
                    {errors.alertMethods ? (
                      <Text
                        style={{
                          ...textStyle(theme, 'caption'),
                          color: theme.color['status.dangerText'],
                        }}
                      >
                        {errors.alertMethods}
                      </Text>
                    ) : null}
                  </View>
                </>
              ) : null}
            </View>
          </Card>

          {errors.submit ? (
            <Text
              style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['status.dangerText'] }}
            >
              {errors.submit}
            </Text>
          ) : null}
          <Button
            fullWidth
            label={
              saving ? t('cron.form.saving') : t(editing ? 'cron.form.save' : 'cron.form.create')
            }
            loading={saving}
            onPress={() => void save()}
            testID="cron-task-save"
          />
        </>
      ) : null}
      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </ScrollView>
  );
}

interface FieldsProps {
  draft: CronTaskDraft;
  errors: Record<string, string>;
  onUpdate: <K extends keyof CronTaskDraft>(key: K, value: CronTaskDraft[K]) => void;
  websiteOptions: readonly CronEntityOption[];
  websiteOptionsPending: boolean;
  websiteOptionsFailed: boolean;
  appOptions: readonly CronEntityOption[];
  appOptionsPending: boolean;
  appOptionsFailed: boolean;
  databaseOptions: readonly CronEntityOption[];
  databaseOptionsPending: boolean;
  databaseOptionsFailed: boolean;
}

function TypeSpecificFields({
  appOptions,
  appOptionsFailed,
  appOptionsPending,
  databaseOptions,
  databaseOptionsFailed,
  databaseOptionsPending,
  draft,
  errors,
  onUpdate,
  websiteOptions,
  websiteOptionsFailed,
  websiteOptionsPending,
}: FieldsProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  if (draft.type === 'shell') {
    return (
      <Card>
        <View style={{ gap: theme.spacing['3'] }}>
          <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
            {t('cron.form.shell')}
          </Text>
          <SegmentedControl
            onChange={(value) => onUpdate('scriptMode', value as 'input' | 'path')}
            options={[
              { label: t('cron.form.scriptInput'), value: 'input' },
              { label: t('cron.form.scriptPath'), value: 'path' },
            ]}
            testID="cron-task-script-mode"
            value={draft.scriptMode}
          />
          <TextField
            error={errors.script}
            label={t(
              draft.scriptMode === 'input' ? 'cron.form.script' : 'cron.form.scriptPathLabel',
            )}
            multiline={draft.scriptMode === 'input'}
            numberOfLines={8}
            onChangeText={(value) => onUpdate('script', value)}
            placeholder={t(
              draft.scriptMode === 'input'
                ? 'cron.form.scriptPlaceholder'
                : 'cron.form.scriptPathPlaceholder',
            )}
            testID="cron-task-script"
            value={draft.script}
          />
          <TextField
            hint={t('cron.form.customExecutor')}
            label={t('cron.form.executor')}
            onChangeText={(value) => onUpdate('executor', value)}
            placeholder={t('cron.form.executorPlaceholder')}
            testID="cron-task-executor"
            value={draft.executor}
          />
        </View>
      </Card>
    );
  }

  if (draft.type === 'website' || draft.type === 'cutWebsiteLog') {
    return (
      <Card>
        <EntitySelection
          error={errors.website}
          failed={websiteOptionsFailed}
          label={t('cron.form.websiteLabel')}
          loading={websiteOptionsPending}
          onChange={(value) => onUpdate('website', value)}
          options={websiteOptions}
          testID="cron-task-website"
          value={draft.website}
        />
      </Card>
    );
  }

  if (draft.type === 'app') {
    return (
      <Card>
        <EntitySelection
          error={errors.appID}
          failed={appOptionsFailed}
          label={t('cron.form.appId')}
          loading={appOptionsPending}
          onChange={(value) => onUpdate('appID', value)}
          options={appOptions}
          testID="cron-task-app"
          value={draft.appID}
        />
      </Card>
    );
  }

  if (draft.type === 'database') {
    return (
      <Card>
        <View style={{ gap: theme.spacing['3'] }}>
          <View style={{ gap: theme.spacing['2'] }}>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.secondary'] }}>
              {t('cron.form.databaseType')}
            </Text>
            <FilterChipRail
              onChange={(value) => {
                onUpdate('dbType', value);
                onUpdate('dbName', '');
              }}
              options={DATABASE_TYPES}
              testID="cron-task-db-type"
              value={draft.dbType}
            />
          </View>
          <EntitySelection
            emptyLabel={t('cron.form.databasesEmpty')}
            label={t('cron.form.databaseName')}
            error={errors.dbName}
            failed={databaseOptionsFailed}
            loading={databaseOptionsPending}
            onChange={(value) => onUpdate('dbName', value)}
            options={databaseOptions}
            testID="cron-task-db-name"
            value={draft.dbName}
          />
        </View>
      </Card>
    );
  }

  if (draft.type === 'directory' || draft.type === 'log') {
    return (
      <Card>
        <View style={{ gap: theme.spacing['3'] }}>
          {draft.type === 'directory' ? (
            <SegmentedControl
              onChange={(value) => onUpdate('isDir', value === 'directory')}
              options={[
                { label: t('cron.form.directoryMode'), value: 'directory' },
                { label: t('cron.form.filesMode'), value: 'files' },
              ]}
              testID="cron-task-source-mode"
              value={draft.isDir ? 'directory' : 'files'}
            />
          ) : null}
          <TextField
            error={errors.sourceDir}
            label={t(
              draft.type === 'directory' && !draft.isDir
                ? 'cron.form.sourceFiles'
                : 'cron.form.sourceDir',
            )}
            onChangeText={(value) => onUpdate('sourceDir', value)}
            placeholder={t(
              draft.type === 'directory' && !draft.isDir
                ? 'cron.form.sourceFilesPlaceholder'
                : 'cron.form.sourceDirPlaceholder',
            )}
            testID="cron-task-source-dir"
            value={draft.sourceDir}
          />
        </View>
      </Card>
    );
  }

  if (draft.type === 'curl') {
    const text = draft.urlItems.map((item) => item.url).join('\n');
    return (
      <Card>
        <View style={{ gap: theme.spacing['3'] }}>
          <TextField
            error={errors.urlItems}
            label={t('cron.form.urlItems')}
            multiline
            numberOfLines={4}
            onChangeText={(value) =>
              onUpdate(
                'urlItems',
                value
                  .split('\n')
                  .map((url, index) => ({
                    header: draft.urlItems[index]?.header ?? '',
                    url: url.trim(),
                  }))
                  .filter((item) => item.url.length > 0),
              )
            }
            placeholder={t('cron.form.urlItemsPlaceholder')}
            testID="cron-task-urls"
            value={text}
          />
          <TextField
            label={t('cron.form.userAgent')}
            onChangeText={(value) =>
              onUpdate(
                'urlItems',
                draft.urlItems.map((item) => ({ ...item, header: value })),
              )
            }
            placeholder={t('cron.form.userAgentPlaceholder')}
            testID="cron-task-user-agent"
            value={draft.urlItems[0]?.header ?? ''}
          />
        </View>
      </Card>
    );
  }

  if (draft.type === 'snapshot') {
    return (
      <Card>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['3'] }}>
          <Text
            style={{
              ...textStyle(theme, 'bodyMedium'),
              color: theme.color['text.primary'],
              flex: 1,
            }}
          >
            {t('cron.form.withImage')}
          </Text>
          <Switch
            accessibilityLabel={t('cron.form.withImage')}
            onValueChange={(value) => onUpdate('snapshotWithImage', value)}
            testID="cron-task-with-image"
            value={draft.snapshotWithImage}
          />
        </View>
      </Card>
    );
  }

  if (draft.type === 'cleanLog') {
    return (
      <Card>
        <View style={{ gap: theme.spacing['2'] }}>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.secondary'] }}>
            {t('cron.form.cleanLogScope')}
          </Text>
          <Checkbox
            checked
            disabled
            label={t('cron.form.cleanLogWebsite')}
            onChange={() => undefined}
          />
        </View>
      </Card>
    );
  }

  return null;
}

interface EntitySelectionProps {
  label: string;
  value: string;
  options: readonly CronEntityOption[];
  loading: boolean;
  failed: boolean;
  error?: string;
  emptyLabel?: string;
  onChange: (value: string) => void;
  testID: string;
}

function EntitySelection({
  emptyLabel,
  error,
  failed,
  label,
  loading,
  onChange,
  options,
  testID,
  value,
}: EntitySelectionProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const selected = selectedIds(value);
  const optionIds = new Set(options.map((option) => option.id));
  const fallbackOptions = selected
    .filter((id) => id !== 'all' && !optionIds.has(id))
    .map((id) => ({ id, label: `#${id}`, meta: '' }));
  const choices = [...options, ...fallbackOptions];

  return (
    <View style={{ gap: theme.spacing['2'] }}>
      <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.secondary'] }}>
        {label}
      </Text>
      <Checkbox
        checked={selected.includes('all')}
        label={t('cron.form.allOption')}
        onChange={() => onChange(toggleSelection(value, 'all'))}
        testID={`${testID}-all`}
      />
      {choices.map((option) => (
        <Checkbox
          checked={selected.includes(option.id)}
          key={option.id}
          label={option.meta ? `${option.label} · ${option.meta}` : option.label}
          onChange={() => onChange(toggleSelection(value, option.id))}
          testID={`${testID}-${option.id}`}
        />
      ))}
      {loading ? (
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {t('cron.form.optionsLoading')}
        </Text>
      ) : null}
      {failed ? (
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}>
          {t('cron.form.optionsFailed')}
        </Text>
      ) : null}
      {!loading && !failed && choices.length === 0 ? (
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {emptyLabel ?? t('cron.form.optionsEmpty')}
        </Text>
      ) : null}
      {error ? (
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
