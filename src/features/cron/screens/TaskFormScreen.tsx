import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CronTranslate } from '@/core/cron/humanize';
import { humanizeCron } from '@/core/cron/humanize';
import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Banner,
  Button,
  Card,
  ErrorState,
  FormField,
  IconButton,
  MonospaceCodeEditor,
  SegmentedControl,
  SelectField,
  Skeleton,
  TextField,
  Toast,
  textStyle,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { useServerSession } from '@/features/servers/hooks/useServerSession';
import { useWebsites } from '@/features/websites/hooks/useWebsites';

import { BACKUP_TARGETS_QUERY_KEY, fetchBackupTargets } from '../api/backups';
import { fetchCronAlertChannels } from '../api/alerts';
import {
  createCronTask,
  cronKeys,
  fetchContainerUsers,
  fetchCronContainers,
  fetchCronTaskDetail,
  fetchCronTasks,
  fetchDeviceUsers,
  updateCronTask,
} from '../api/cron';
import type { CronTaskDetail, CronAlertTriggerMode } from '../api/types';
import { CronAlertCard } from '../components/CronAlertCard';
import { ScheduleEditor, scheduleErrorText } from '../components/ScheduleEditor';
import { useCronNextRuns } from '../hooks/useCronRecords';
import {
  buildCleanLogContentUpdate,
  buildCleanLogCreateBody,
  buildCronAlertFields,
  buildScheduleSpec,
  buildShellContentUpdate,
  buildShellCreateBody,
  buildUrlContentUpdate,
  buildUrlCreateBody,
  buildWebsiteContentUpdate,
  buildWebsiteCreateBody,
  changedFields,
  defaultScheduleDraft,
  normalizeAlertMethodIds,
  parseSchedule,
  type ScheduleDraft,
  type UrlItemInput,
} from '../schedule';

function paramOf(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

type FormKind = 'curl' | 'website' | 'shell' | 'cleanLog';

const EDITABLE_KINDS: readonly FormKind[] = ['curl', 'website', 'shell', 'cleanLog'];

/** Alert fields are part of every create body and every allowed edit patch. */
const ALERT_KEYS = ['alertCount', 'alertTitle', 'alertMethod', 'alertTriggerMode'] as const;

const CONTENT_KEYS: Record<FormKind, readonly string[]> = {
  cleanLog: ['name', 'scopes', ...ALERT_KEYS],
  curl: ['name', 'url', 'urlItems', 'timeout', 'retryTimes', ...ALERT_KEYS],
  shell: [
    'name',
    'executor',
    'scriptMode',
    'script',
    'command',
    'containerName',
    'user',
    'timeout',
    'retryTimes',
    ...ALERT_KEYS,
  ],
  website: [
    'name',
    'website',
    'downloadAccountID',
    'sourceAccountIDs',
    'retainCopies',
    ...ALERT_KEYS,
  ],
};

const HOST_EXECUTORS = ['bash', 'sh', 'python', 'python2', 'python3'] as const;
const CONTAINER_COMMANDS = ['ash', 'bash', 'sh'] as const;

const TYPE_LABEL_KEYS = {
  cleanLog: 'cron.form.types.cleanLog',
  curl: 'cron.form.types.url',
  shell: 'cron.form.types.shell',
  website: 'cron.form.types.website',
} as const;

const ALERT_MODE_LABEL_KEYS = {
  both: 'cron.form.alert.modes.both',
  failed: 'cron.form.alert.modes.failed',
  success: 'cron.form.alert.modes.success',
} as const;

function lineCount(value: string): number {
  return value.length === 0 ? 0 : value.split('\n').length;
}

function kindOf(type: string): FormKind | null {
  return (EDITABLE_KINDS as readonly string[]).includes(type) ? (type as FormKind) : null;
}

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

  const serverId = paramOf(params.serverId);
  const taskId = Number(paramOf(params.taskId));
  const { session } = useServerSession(serverId);

  const [kind, setKind] = useState<FormKind>('shell');
  const [name, setName] = useState('');
  const [urlItems, setUrlItems] = useState<UrlItemInput[]>([{ header: '', url: '' }]);
  const [timeout, setTimeoutText] = useState('30');
  const [retryTimes, setRetryTimes] = useState('3');
  const [website, setWebsite] = useState('');
  const [accountId, setAccountId] = useState('');
  const [retainCopies, setRetainCopies] = useState('2');
  const [inContainer, setInContainer] = useState(false);
  const [executor, setExecutor] = useState('bash');
  const [command, setCommand] = useState('sh');
  const [containerName, setContainerName] = useState('');
  const [user, setUser] = useState('');
  const [script, setScript] = useState('');
  const [alertEnabled, setAlertEnabled] = useState(false);
  const [alertTriggerMode, setAlertTriggerMode] = useState<CronAlertTriggerMode>('failed');
  const [alertChannelIds, setAlertChannelIds] = useState<string[]>([]);
  const [alertCount, setAlertCount] = useState('3');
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
    enabled: session != null && (kind === 'website' || mode === 'edit'),
    queryKey: [...BACKUP_TARGETS_QUERY_KEY, serverId],
    queryFn: () => fetchBackupTargets(session!),
    retry: false,
    staleTime: 60_000,
  });

  const websites = useWebsites(serverId, session != null && kind === 'website', false);

  const shellActive = kind === 'shell';
  const usersQuery = useQuery({
    enabled: session != null && shellActive && !inContainer,
    queryKey: cronKeys.deviceUsers(serverId),
    queryFn: () => fetchDeviceUsers(session!),
    retry: false,
    staleTime: 60_000,
  });
  const containersQuery = useQuery({
    enabled: session != null && shellActive && inContainer,
    queryKey: cronKeys.containers(serverId),
    queryFn: () => fetchCronContainers(session!),
    retry: false,
    staleTime: 60_000,
  });
  const containerUsersQuery = useQuery({
    enabled: session != null && shellActive && inContainer && containerName.length > 0,
    queryKey: cronKeys.containerUsers(serverId, containerName),
    queryFn: () => fetchContainerUsers(session!, containerName),
    retry: false,
    staleTime: 60_000,
  });

  const alertChannelsQuery = useQuery({
    enabled: session != null,
    queryKey: cronKeys.alertChannels(serverId),
    queryFn: () => fetchCronAlertChannels(session!),
    retry: false,
    staleTime: 60_000,
  });
  const alertChannels = useMemo(() => alertChannelsQuery.data ?? [], [alertChannelsQuery.data]);

  useEffect(() => {
    if (mode !== 'edit' || initialized || detailQuery.data == null) {
      return;
    }
    const detail = detailQuery.data;
    setSnapshot(detail);
    setKind(kindOf(detail.type) ?? 'curl');
    setName(detail.name);
    setUrlItems(
      detail.urlItems.length > 0
        ? detail.urlItems.map((item) => ({ header: item.header, url: item.url }))
        : [{ header: '', url: detail.url }],
    );
    setTimeoutText(String(detail.timeout));
    setRetryTimes(String(detail.retryTimes));
    setWebsite(detail.website);
    setAccountId(detail.downloadAccountID > 0 ? String(detail.downloadAccountID) : '');
    setRetainCopies(String(detail.retainCopies));
    setInContainer(detail.containerName.length > 0);
    setExecutor(detail.executor.length > 0 ? detail.executor : 'bash');
    setCommand(detail.command.length > 0 ? detail.command : 'sh');
    setContainerName(detail.containerName);
    setUser(detail.user);
    setScript(detail.script);
    setAlertEnabled(detail.alertCount > 0);
    setAlertTriggerMode(detail.alertTriggerMode);
    setAlertChannelIds(
      detail.alertMethod
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0),
    );
    setAlertCount(detail.alertCount > 0 ? String(detail.alertCount) : '3');
    setDraft(parseSchedule(detail.spec));
    setInitialized(true);
  }, [detailQuery.data, initialized, mode]);

  // `load/info` may still carry legacy channel types (`mail`, `webhook`); map
  // them to config ids once the channel list arrives.
  useEffect(() => {
    if (mode !== 'edit' || !initialized || alertChannels.length === 0) {
      return;
    }
    setAlertChannelIds((current) => {
      const normalized = normalizeAlertMethodIds(current, alertChannels);
      return normalized.length === current.length &&
        normalized.every((id, index) => id === current[index])
        ? current
        : normalized;
    });
  }, [alertChannels, initialized, mode]);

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

  const userOptions = useMemo(() => {
    const source = inContainer ? (containerUsersQuery.data ?? []) : (usersQuery.data ?? []);
    const values = [...source];
    if (user.length > 0 && !values.includes(user)) {
      values.unshift(user);
    }
    return values.map((value) => ({ label: value, value }));
  }, [containerUsersQuery.data, inContainer, user, usersQuery.data]);

  const executorOptions = useMemo(() => {
    const values: string[] = [...HOST_EXECUTORS];
    if (executor.length > 0 && !values.includes(executor)) {
      values.unshift(executor);
    }
    return values.map((value) => ({ label: value, value }));
  }, [executor]);

  const commandOptions = useMemo(() => {
    const values: string[] = [...CONTAINER_COMMANDS];
    if (command.length > 0 && !values.includes(command)) {
      values.unshift(command);
    }
    return values.map((value) => ({
      description: `/bin/${value}`,
      label: value,
      value,
    }));
  }, [command]);

  const containerOptions = useMemo(
    () =>
      (containersQuery.data ?? []).map((item) => ({
        description: item.state,
        label: item.name,
        value: item.name,
      })),
    [containersQuery.data],
  );

  const shellScriptEditable =
    mode === 'create' ||
    (snapshot != null && (snapshot.scriptMode === '' || snapshot.scriptMode === 'input'));

  const supportedType =
    mode === 'create' || (snapshot != null && kindOf(snapshot.type) != null && shellScriptEditable);

  const buildBody = (): ReturnType<typeof buildShellCreateBody> | null => {
    if (!built.ok) {
      setProblem(built.error);
      return null;
    }
    switch (kind) {
      case 'curl': {
        const result = buildUrlCreateBody(
          { items: urlItems, name, retryTimes, timeout },
          built.value,
        );
        if (!result.ok) {
          setProblem(result.error);
          return null;
        }
        return result;
      }
      case 'website': {
        const result = buildWebsiteCreateBody(
          { accountId, name, retainCopies, website },
          built.value,
        );
        if (!result.ok) {
          setProblem(result.error);
          return null;
        }
        return result;
      }
      case 'shell': {
        const result = buildShellCreateBody(
          {
            command,
            containerName,
            executor,
            inContainer,
            name,
            retryTimes,
            script,
            timeout,
            user,
          },
          built.value,
        );
        if (!result.ok) {
          setProblem(result.error);
          return null;
        }
        return result;
      }
      case 'cleanLog': {
        const result = buildCleanLogCreateBody({ name }, built.value);
        if (!result.ok) {
          setProblem(result.error);
          return null;
        }
        return result;
      }
    }
  };

  const withAlertFields = (value: Record<string, unknown>): Record<string, unknown> | null => {
    const alert = buildCronAlertFields({
      channelIds: alertChannelIds,
      count: alertCount,
      enabled: alertEnabled,
      title: t('cron.form.alert.titleTemplate', {
        name: name.trim(),
        type: t(TYPE_LABEL_KEYS[kind]),
      }),
      triggerMode: alertTriggerMode,
    });
    if (!alert.ok) {
      setProblem(alert.error);
      return null;
    }
    return { ...value, ...alert.value };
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
    const payload = withAlertFields(body.value);
    if (payload == null) {
      return;
    }
    setPending(true);
    let writeSucceeded = false;
    try {
      await createCronTask(session, payload);
      // The POST has landed: a failing read-back must not be reported as a
      // failed create, or the user retries and schedules a duplicate task.
      writeSucceeded = true;
      const expectedName = String(payload.name);
      const expectedType = String(payload.type);
      const tasks = await fetchCronTasks(session);
      const created = tasks
        .filter((task) => task.name === expectedName && task.type === expectedType)
        .sort((a, b) => b.id - a.id)[0];
      await queryClient.invalidateQueries({ queryKey: cronKeys.list(serverId) });
      if (created == null) {
        setToast({ message: t('cron.form.createdUnlocated'), tone: 'success' });
        router.navigate({ pathname: '/(tabs)/tasks', params: { serverId } });
        return;
      }
      const detail = await fetchCronTaskDetail(session, created.id);
      if (detail == null) {
        setToast({ message: t('cron.form.createdUnlocated'), tone: 'success' });
        router.navigate({ pathname: '/(tabs)/tasks', params: { serverId } });
        return;
      }
      const keys = CONTENT_KEYS[kind];
      const expected = Object.fromEntries(keys.map((key) => [key, payload[key]]));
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
    } catch {
      if (writeSucceeded) {
        setToast({ message: t('cron.form.createdUnlocated'), tone: 'success' });
        router.navigate({ pathname: '/(tabs)/tasks', params: { serverId } });
        return;
      }
      setToast({ message: t('cron.toast.failed'), tone: 'danger' });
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
      const allowed = CONTENT_KEYS[kind];
      const guardIgnore = [...allowed, 'spec'];
      if (changedFields(snapshot.raw, fresh.raw, guardIgnore).length > 0) {
        setConflict(true);
        return;
      }
      let body: ReturnType<typeof buildShellContentUpdate>;
      switch (kind) {
        case 'curl':
          body = buildUrlContentUpdate(fresh, {
            items: urlItems,
            name,
            retryTimes,
            timeout,
          });
          break;
        case 'website':
          body = buildWebsiteContentUpdate(fresh, { accountId, name, retainCopies, website });
          break;
        case 'shell':
          body = buildShellContentUpdate(fresh, {
            command,
            containerName,
            executor,
            inContainer,
            name,
            retryTimes,
            script,
            timeout,
            user,
          });
          break;
        case 'cleanLog':
          body = buildCleanLogContentUpdate(fresh, { name });
          break;
      }
      if (!body.ok) {
        setProblem(body.error);
        return;
      }
      const payload = withAlertFields(body.value);
      if (payload == null) {
        return;
      }
      await updateCronTask(session, payload);
      const after = await fetchCronTaskDetail(session, fresh.id);
      if (after == null || changedFields(fresh.raw, after.raw, guardIgnore).length > 0) {
        setVerifyFailed(true);
        await detailQuery.refetch();
        return;
      }
      setSnapshot(after);
      await queryClient.invalidateQueries({ queryKey: cronKeys.list(serverId) });
      queryClient.setQueryData(cronKeys.detail(serverId, fresh.id), after);
      setToast({ message: t('cron.form.saved'), tone: 'success' });
      router.back();
    } catch {
      setToast({ message: t('cron.toast.failed'), tone: 'danger' });
    } finally {
      setPending(false);
    }
  };

  const error = detailQuery.error;
  const gone = mode === 'edit' && detailQuery.isSuccess && detailQuery.data == null;
  const loading = mode === 'edit' && detailQuery.isPending && error == null;

  const shellTarget = inContainer ? `${containerName} · ${command}` : executor;
  const scriptLines = lineCount(script);

  const updateUrlItem = (index: number, patch: Partial<UrlItemInput>) => {
    setUrlItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
  };
  const addUrlItem = () => {
    setUrlItems((current) => [...current, { header: '', url: '' }]);
  };
  const removeUrlItem = (index: number) => {
    setUrlItems((current) =>
      current.length <= 1 ? current : current.filter((_, itemIndex) => itemIndex !== index),
    );
  };
  const summarizeUrls = useCallback(
    (items: UrlItemInput[]): string => {
      const filled = items.filter(
        (item) => item.url.trim().length > 0 || item.header.trim().length > 0,
      );
      const first = filled[0]?.url.trim() ?? '';
      return filled.length > 1
        ? t('cron.form.urlSummary', { count: filled.length, url: first })
        : first;
    },
    [t],
  );

  const summarizeAlert = useCallback(
    (
      enabled: boolean,
      mode: CronAlertTriggerMode,
      ids: readonly string[],
      count: string,
    ): string => {
      if (!enabled) {
        return t('cron.form.alert.off');
      }
      const names = alertChannels
        .filter((channel) => ids.includes(String(channel.id)))
        .map((channel) => channel.title || channel.type)
        .join('、');
      return t('cron.form.alert.summary', {
        channels: names.length > 0 ? names : '—',
        mode: t(ALERT_MODE_LABEL_KEYS[mode]),
        times: count,
      });
    },
    [alertChannels, t],
  );

  const diffRows = useMemo<DiffRow[]>(() => {
    const scheduleRow = (before: string): DiffRow => ({
      after: built.ok ? humanizeCron(built.value, tr) : '',
      before,
      label: t('cron.schedule.mode'),
    });
    if (mode === 'create') {
      const target =
        kind === 'curl'
          ? summarizeUrls(urlItems)
          : kind === 'website'
            ? `${website} · ${targetsQuery.data?.find((item) => String(item.id) === accountId)?.name ?? accountId}`
            : kind === 'shell'
              ? shellTarget
              : t('cron.form.cleanLogWebsite');
      const rows: DiffRow[] = [
        { after: name, before: '', label: t('cron.form.name') },
        scheduleRow(''),
        {
          after: target,
          before: '',
          label: kind === 'curl' ? t('cron.form.url') : t('cron.schedule.target'),
        },
      ];
      if (kind === 'shell') {
        rows.push({
          after: scriptLines > 0 ? t('cron.form.scriptLines', { count: scriptLines }) : '',
          before: '',
          label: t('cron.form.script'),
        });
      }
      rows.push({
        after: summarizeAlert(alertEnabled, alertTriggerMode, alertChannelIds, alertCount),
        before: '',
        label: t('cron.form.alert.title'),
      });
      return rows;
    }
    if (snapshot == null) {
      return [];
    }
    const alertRow: DiffRow = {
      after: summarizeAlert(alertEnabled, alertTriggerMode, alertChannelIds, alertCount),
      before: summarizeAlert(
        snapshot.alertCount > 0,
        snapshot.alertTriggerMode,
        snapshot.alertMethod.split(',').filter((item) => item.trim().length > 0),
        String(snapshot.alertCount > 0 ? snapshot.alertCount : 3),
      ),
      label: t('cron.form.alert.title'),
    };
    if (kind === 'curl') {
      const previousItems =
        snapshot.urlItems.length > 0 ? snapshot.urlItems : [{ header: '', url: snapshot.url }];
      return [
        { after: name, before: snapshot.name, label: t('cron.form.name') },
        scheduleRow(humanizeCron(snapshot.spec, tr)),
        {
          after: summarizeUrls(urlItems),
          before: summarizeUrls(previousItems),
          label: t('cron.form.url'),
        },
        { after: timeout, before: String(snapshot.timeout), label: t('cron.form.timeout') },
        {
          after: retryTimes,
          before: String(snapshot.retryTimes),
          label: t('cron.form.retry'),
        },
        alertRow,
      ];
    }
    if (kind === 'website') {
      return [
        { after: name, before: snapshot.name, label: t('cron.form.name') },
        scheduleRow(humanizeCron(snapshot.spec, tr)),
        { after: website, before: snapshot.website, label: t('cron.form.website') },
        {
          after:
            targetsQuery.data?.find((item) => String(item.id) === accountId)?.name ?? accountId,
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
        alertRow,
      ];
    }
    if (kind === 'shell') {
      const beforeTarget =
        snapshot.containerName.length > 0
          ? `${snapshot.containerName} · ${snapshot.command}`
          : snapshot.executor;
      return [
        { after: name, before: snapshot.name, label: t('cron.form.name') },
        scheduleRow(humanizeCron(snapshot.spec, tr)),
        {
          after: shellTarget,
          before: beforeTarget,
          label: inContainer ? t('cron.form.container') : t('cron.form.executor'),
        },
        {
          after: user.length > 0 ? user : t('cron.form.shellUserDefault'),
          before: snapshot.user.length > 0 ? snapshot.user : t('cron.form.shellUserDefault'),
          label: t('cron.form.shellUser'),
        },
        {
          after: scriptLines > 0 ? t('cron.form.scriptLines', { count: scriptLines }) : '',
          before: t('cron.form.scriptLines', { count: lineCount(snapshot.script) }),
          label: t('cron.form.script'),
        },
        alertRow,
      ];
    }
    return [
      { after: name, before: snapshot.name, label: t('cron.form.name') },
      scheduleRow(humanizeCron(snapshot.spec, tr)),
      {
        after: t('cron.form.cleanLogWebsite'),
        before: t('cron.form.cleanLogWebsite'),
        label: t('cron.form.cleanLogScope'),
      },
      alertRow,
    ];
  }, [
    accountId,
    alertChannelIds,
    alertCount,
    alertEnabled,
    alertTriggerMode,
    built,
    inContainer,
    kind,
    mode,
    name,
    retainCopies,
    retryTimes,
    scriptLines,
    shellTarget,
    snapshot,
    summarizeAlert,
    summarizeUrls,
    t,
    targetsQuery.data,
    timeout,
    tr,
    urlItems,
    user,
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
                        const next = value as FormKind;
                        if (
                          next === 'cleanLog' &&
                          kind !== 'cleanLog' &&
                          name.trim().length === 0
                        ) {
                          setName(t('cron.form.cleanLogName'));
                        }
                        setKind(next);
                      }}
                      options={[
                        { label: t('cron.form.types.shell'), value: 'shell' },
                        { label: t('cron.form.types.url'), value: 'curl' },
                        { label: t('cron.form.types.website'), value: 'website' },
                        { label: t('cron.form.types.cleanLog'), value: 'cleanLog' },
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
                    {urlItems.map((item, index) => (
                      <View key={`url-item-${index}`} style={{ gap: theme.spacing['2'] }}>
                        <TextField
                          editable={!pending}
                          keyboardType="url"
                          label={
                            index === 0
                              ? t('cron.form.url')
                              : t('cron.form.urlIndex', { index: index + 1 })
                          }
                          onChangeText={(value) => updateUrlItem(index, { url: value })}
                          placeholder={t('cron.form.urlPlaceholder')}
                          testID={index === 0 ? 'task-form-url' : `task-form-url-${index}`}
                          value={item.url}
                        />
                        <TextField
                          editable={!pending}
                          label={t('cron.form.urlHeader')}
                          onChangeText={(value) => updateUrlItem(index, { header: value })}
                          placeholder={t('cron.form.urlHeaderPlaceholder')}
                          testID={
                            index === 0 ? 'task-form-url-header' : `task-form-url-header-${index}`
                          }
                          value={item.header}
                        />
                        {urlItems.length > 1 ? (
                          <Button
                            disabled={pending}
                            label={t('cron.form.removeUrl')}
                            onPress={() => removeUrlItem(index)}
                            testID={`task-form-url-remove-${index}`}
                            variant="ghost"
                          />
                        ) : null}
                      </View>
                    ))}
                    <Button
                      disabled={pending}
                      label={t('cron.form.addUrl')}
                      onPress={addUrlItem}
                      testID="task-form-url-add"
                      variant="secondary"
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
                ) : null}

                {kind === 'website' ? (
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
                ) : null}

                {kind === 'shell' ? (
                  <>
                    <View style={{ gap: theme.spacing['2'] }}>
                      <Text
                        style={{
                          ...textStyle(theme, 'caption'),
                          color: theme.color['text.secondary'],
                        }}
                      >
                        {t('cron.form.shellEnv')}
                      </Text>
                      <SegmentedControl
                        disabled={pending}
                        onChange={(value) => {
                          setProblem(null);
                          setInContainer(value === 'container');
                          setUser('');
                        }}
                        options={[
                          { label: t('cron.form.envHost'), value: 'host' },
                          { label: t('cron.form.envContainer'), value: 'container' },
                        ]}
                        testID="task-form-shell-env"
                        value={inContainer ? 'container' : 'host'}
                      />
                    </View>

                    {inContainer ? (
                      <>
                        <SelectField
                          disabled={pending || containerOptions.length === 0}
                          hint={
                            containerOptions.length === 0 ? t('cron.form.noContainers') : undefined
                          }
                          label={t('cron.form.container')}
                          onChange={(value) => {
                            setContainerName(value);
                            setUser('');
                          }}
                          options={containerOptions}
                          placeholder={t('cron.form.containerPlaceholder')}
                          required
                          testID="task-form-container"
                          value={containerName}
                        />
                        <SelectField
                          disabled={pending}
                          label={t('cron.form.command')}
                          onChange={setCommand}
                          options={commandOptions}
                          placeholder={t('cron.form.commandPlaceholder')}
                          required
                          testID="task-form-command"
                          value={command}
                        />
                      </>
                    ) : (
                      <SelectField
                        disabled={pending}
                        label={t('cron.form.executor')}
                        onChange={setExecutor}
                        options={executorOptions}
                        placeholder={t('cron.form.executorPlaceholder')}
                        required
                        testID="task-form-executor"
                        value={executor}
                      />
                    )}

                    <SelectField
                      disabled={pending}
                      hint={
                        userOptions.length === 0
                          ? t('cron.form.noUsers')
                          : t('cron.form.shellUserHint')
                      }
                      label={t('cron.form.shellUser')}
                      onChange={setUser}
                      options={userOptions}
                      placeholder={t('cron.form.shellUserPlaceholder')}
                      testID="task-form-user"
                      value={user}
                    />

                    <FormField label={t('cron.form.script')} testID="task-form-script-field">
                      <MonospaceCodeEditor
                        editable={!pending}
                        onChangeText={setScript}
                        placeholder={t('cron.form.scriptPlaceholder')}
                        testID="task-form-script"
                        value={script}
                      />
                    </FormField>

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
                ) : null}

                {kind === 'cleanLog' ? (
                  <>
                    <FormField label={t('cron.form.cleanLogScope')} testID="task-form-scope">
                      <Text
                        style={{
                          ...textStyle(theme, 'body'),
                          color: theme.color['text.primary'],
                        }}
                        testID="task-form-scope-website"
                      >
                        {t('cron.form.cleanLogWebsite')}
                      </Text>
                    </FormField>
                    <Text
                      style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                    >
                      {t('cron.form.cleanLogNote')}
                    </Text>
                  </>
                ) : null}
              </View>
            </Card>

            <CronAlertCard
              channels={alertChannels}
              channelsError={alertChannelsQuery.isError}
              channelsLoading={alertChannelsQuery.isPending}
              count={alertCount}
              disabled={pending}
              enabled={alertEnabled}
              onCountChange={setAlertCount}
              onEnabledChange={setAlertEnabled}
              onToggleChannel={(id) => {
                setAlertChannelIds((current) =>
                  current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
                );
              }}
              onTriggerModeChange={setAlertTriggerMode}
              selectedIds={alertChannelIds}
              triggerMode={alertTriggerMode}
            />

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
