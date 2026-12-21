import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { containerStatus } from '@/core/status';
import { useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  ErrorState,
  IconButton,
  KeyValueCard,
  LogStreamBox,
  SegmentedControl,
  Skeleton,
  StatusChip,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import type { ContainerAction } from '../api/types';
import { useContainerDetail } from '../hooks/useContainerDetail';
import { useContainerLogs } from '../hooks/useContainerLogs';

const STATUS_KEY = {
  abnormal: 'status.container.abnormal',
  restarting: 'status.container.restarting',
  running: 'status.container.running',
  stopped: 'status.container.stopped',
} as const;

const TOAST_KEYS = {
  remove: 'containers.detail.toast.deleted',
  restart: 'containers.detail.toast.restarted',
  start: 'containers.detail.toast.started',
  stop: 'containers.detail.toast.stopped',
} as const;

const LINE_COUNTS = [100, 200, 500, 1000] as const;

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function ContainerDetailScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    id?: string | string[];
    tab?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();

  const serverId = paramOf(params.serverId) ?? '';
  const name = paramOf(params.id) ?? '';
  const [focused, setFocused] = useState(true);
  const [tab, setTab] = useState<'info' | 'logs'>(paramOf(params.tab) === 'logs' ? 'logs' : 'info');
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [tail, setTail] = useState(200);
  const [follow, setFollow] = useState(false);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const { detailQuery, gone, operate, pending, session } = useContainerDetail(
    serverId,
    name,
    focused,
  );
  const detail = detailQuery.data;
  const status = containerStatus(detail?.state ?? '');
  const running = status.labelKey === 'running' || status.labelKey === 'restarting';

  const logs = useContainerLogs(session, name, {
    enabled: focused && tab === 'logs',
    follow,
    tail,
  });

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string, tone: Tone) => setToast({ message, tone });

  const run = useCallback(
    async (action: ContainerAction): Promise<boolean> => {
      const ok = await operate(action);
      if (ok) {
        if (action === 'remove') {
          router.back();
        } else {
          showToast(t(TOAST_KEYS[action]), 'success');
        }
      } else {
        showToast(t('containers.detail.toast.failed'), 'danger');
      }
      return ok;
    },
    [operate, router, t],
  );

  const confirmLifecycle = (action: 'start' | 'stop' | 'restart') => {
    const copy = {
      restart: {
        body: t('containers.confirm.restartBody', { name }),
        confirmLabel: t('containers.confirm.restart'),
        title: t('containers.confirm.restartTitle'),
      },
      start: {
        body: t('containers.confirm.startBody', { name }),
        confirmLabel: t('containers.confirm.start'),
        title: t('containers.confirm.startTitle'),
      },
      stop: {
        body: t('containers.confirm.stopBody', { name }),
        confirmLabel: t('containers.confirm.stop'),
        title: t('containers.confirm.stopTitle'),
      },
    }[action];

    void confirm({
      cancelLabel: t('containers.detail.delete.cancel'),
      confirmLabel: copy.confirmLabel,
      description: copy.body,
      onConfirm: async () => {
        if (!(await run(action))) {
          throw new Error('operation failed');
        }
      },
      title: copy.title,
      tone: 'warning',
    });
  };

  const confirmDelete = () => {
    void confirm({
      cancelLabel: t('containers.detail.delete.cancel'),
      checkboxes: running
        ? [{ key: 'force', label: t('containers.detail.delete.force'), required: true }]
        : undefined,
      confirmLabel: t('containers.detail.delete.confirm'),
      description: t('containers.detail.delete.description', { name }),
      onConfirm: async () => {
        if (!(await run('remove'))) {
          throw new Error('delete failed');
        }
      },
      title: t('containers.detail.delete.title'),
      tone: 'danger',
    });
  };

  const copyLogs = async () => {
    try {
      await Clipboard.setStringAsync(logs.lines.join('\n'));
      showToast(t('containers.logs.copied', { count: logs.lines.length }), 'success');
    } catch {
      showToast(t('containers.logs.copyFailed'), 'danger');
    }
  };

  const back = () => router.back();

  const header = (title: string) => (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: theme.spacing['2'],
        minHeight: theme.spacing['8'] + theme.spacing['4'],
      }}
    >
      <IconButton
        accessibilityLabel={t('containers.detail.back')}
        icon={
          <ChevronLeftIcon
            color={theme.color['text.primary']}
            size={theme.iconSize.md}
            strokeWidth={theme.borderWidth.iconStroke}
          />
        }
        onPress={back}
        testID="container-detail-back"
      />
      <Text
        numberOfLines={1}
        style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'], flex: 1 }}
      >
        {title}
      </Text>
      <IconButton
        accessibilityLabel={t('containers.refresh')}
        icon={
          <RefreshIcon
            color={theme.color['text.primary']}
            size={theme.iconSize.md}
            strokeWidth={theme.borderWidth.iconStroke}
          />
        }
        onPress={() => {
          void detailQuery.refetch();
        }}
        testID="container-detail-refresh"
      />
    </View>
  );

  if (gone) {
    return (
      <View
        style={{
          backgroundColor: theme.color['bg.canvas'],
          flex: 1,
          justifyContent: 'center',
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top,
        }}
      >
        <Card>
          <ErrorState
            actionLabel={t('containers.detail.back')}
            message={t('containers.detail.goneBody')}
            onAction={back}
            title={t('containers.detail.goneTitle')}
          />
        </Card>
      </View>
    );
  }

  const error = detailQuery.error;

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['6'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['2'],
        }}
        keyboardShouldPersistTaps="handled"
        testID="container-detail-scroll"
      >
        {header(t('containers.detail.title'))}

        {detail != null ? (
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
            <Text
              numberOfLines={1}
              style={{
                ...textStyle(theme, 'bodyMedium'),
                color: theme.color['text.primary'],
                flex: 1,
              }}
            >
              {detail.name}
            </Text>
            <StatusChip label={t(STATUS_KEY[status.labelKey])} tone={status.tone} />
          </View>
        ) : null}

        <SegmentedControl
          onChange={(next) => setTab(next === 'logs' ? 'logs' : 'info')}
          options={[
            { label: t('containers.detail.tabs.info'), value: 'info' },
            { label: t('containers.detail.tabs.logs'), value: 'logs' },
          ]}
          testID="container-detail-tabs"
          value={tab}
        />

        {error != null && detail == null ? (
          <Card>
            <ErrorState
              actionLabel={t('containers.retry')}
              message={
                error instanceof PanelRequestError
                  ? error.panelError.message
                  : t('containers.error')
              }
              onAction={() => {
                void detailQuery.refetch();
              }}
              title={t('containers.error')}
            />
          </Card>
        ) : null}

        {detail == null && error == null ? (
          <View style={{ gap: theme.spacing.cardGap }} testID="container-detail-loading">
            <Skeleton height={180} radius={theme.radius.lg} />
            <Skeleton height={120} radius={theme.radius.lg} />
            <Skeleton height={120} radius={theme.radius.lg} />
          </View>
        ) : null}

        {detail != null && tab === 'info' ? (
          <>
            <KeyValueCard
              title={t('containers.detail.sections.info')}
              rows={[
                { label: t('containers.detail.name'), mono: true, value: detail.name },
                { label: t('containers.detail.image'), mono: true, value: detail.image },
                { label: t('containers.detail.state'), value: t(STATUS_KEY[status.labelKey]) },
                { label: t('containers.detail.createdAt'), value: detail.createdAt },
                {
                  label: t('containers.detail.restartPolicy'),
                  value: detail.restartPolicy || '—',
                },
              ]}
              testID="container-detail-info"
            />

            <Card>
              <Text
                style={{
                  ...textStyle(theme, 'cardTitle'),
                  color: theme.color['text.primary'],
                  marginBottom: theme.spacing['2'],
                }}
              >
                {t('containers.detail.sections.envs')}
              </Text>
              {detail.envs.length === 0 ? (
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {t('containers.detail.emptyEnvs')}
                </Text>
              ) : (
                detail.envs.map((env, index) => {
                  const hidden = env.sensitive && revealed[env.key] !== true;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      key={`${env.key}-${index}`}
                      onPress={() => {
                        if (env.sensitive) {
                          setRevealed((current) => ({ ...current, [env.key]: !current[env.key] }));
                        }
                      }}
                      style={{
                        borderTopColor: theme.color['border.hairline'],
                        borderTopWidth: index === 0 ? 0 : theme.borderWidth.hairline,
                        gap: theme.spacing['1'],
                        paddingVertical: theme.spacing['2'],
                      }}
                      testID={`container-env-${env.key}`}
                    >
                      <Text
                        style={{
                          ...textStyle(theme, 'caption'),
                          color: theme.color['text.muted'],
                        }}
                      >
                        {env.key}
                      </Text>
                      <Text
                        selectable={!hidden}
                        style={{
                          ...textStyle(theme, 'code'),
                          color: theme.color['text.primary'],
                        }}
                      >
                        {hidden ? `•••••• (${t('containers.detail.envHidden')})` : env.value}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </Card>

            <KeyValueCard
              title={t('containers.detail.sections.networks')}
              rows={
                detail.networks.length === 0
                  ? [
                      {
                        label: t('containers.detail.sections.networks'),
                        value: t('containers.detail.emptyNetworks'),
                      },
                    ]
                  : detail.networks.map((network) => ({
                      label: network.name.length > 0 ? network.name : '—',
                      mono: true,
                      value: network.ip.length > 0 ? network.ip : '—',
                    }))
              }
            />

            <Card>
              <Text
                style={{
                  ...textStyle(theme, 'cardTitle'),
                  color: theme.color['text.primary'],
                  marginBottom: theme.spacing['2'],
                }}
              >
                {t('containers.detail.sections.mounts')}
              </Text>
              {detail.mounts.length === 0 ? (
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {t('containers.detail.emptyMounts')}
                </Text>
              ) : (
                detail.mounts.map((mount, index) => (
                  <View
                    key={`${mount.source}-${mount.target}-${index}`}
                    style={{
                      borderTopColor: theme.color['border.hairline'],
                      borderTopWidth: index === 0 ? 0 : theme.borderWidth.hairline,
                      gap: theme.spacing['1'],
                      paddingVertical: theme.spacing['2'],
                    }}
                    testID={`container-mount-${index}`}
                  >
                    <Text
                      selectable
                      style={{
                        ...textStyle(theme, 'code'),
                        color: theme.color['text.primary'],
                      }}
                    >
                      {mount.source}
                    </Text>
                    <View
                      style={{
                        alignItems: 'center',
                        flexDirection: 'row',
                        gap: theme.spacing['2'],
                      }}
                    >
                      <Text
                        selectable
                        style={{
                          ...textStyle(theme, 'code'),
                          color: theme.color['text.muted'],
                          flexShrink: 1,
                        }}
                      >
                        {mount.target}
                      </Text>
                      {mount.mode.length > 0 ? (
                        <StatusChip label={mount.mode} tone="neutral" />
                      ) : null}
                    </View>
                  </View>
                ))
              )}
            </Card>

            <KeyValueCard
              title={t('containers.detail.sections.ports')}
              rows={
                detail.ports.length === 0
                  ? [{ label: t('containers.ports'), value: t('containers.noPorts') }]
                  : detail.ports.map((port) => ({
                      label: port.host,
                      mono: true,
                      value: `${port.container}/${port.protocol}`,
                    }))
              }
            />

            <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  label={
                    containerStatus(detail.state).labelKey === 'running'
                      ? t('containers.detail.actions.stop')
                      : t('containers.detail.actions.start')
                  }
                  loading={pending === 'stop' || pending === 'start'}
                  disabled={pending != null}
                  onPress={() =>
                    confirmLifecycle(
                      containerStatus(detail.state).labelKey === 'running' ? 'stop' : 'start',
                    )
                  }
                  testID="container-detail-power"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  label={t('containers.detail.actions.restart')}
                  loading={pending === 'restart'}
                  disabled={pending != null}
                  onPress={() => confirmLifecycle('restart')}
                  testID="container-detail-restart"
                  variant="secondary"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  label={t('containers.detail.actions.delete')}
                  disabled={pending != null}
                  onPress={confirmDelete}
                  testID="container-detail-delete"
                  variant="danger"
                />
              </View>
            </View>
          </>
        ) : null}

        {detail != null && tab === 'logs' ? (
          <View style={{ gap: theme.spacing['2'] }}>
            {logs.error ? (
              <Card>
                <ErrorState
                  actionLabel={t('containers.retry')}
                  message={t('containers.logs.failedBody')}
                  onAction={logs.reload}
                  title={t('containers.logs.failed')}
                />
              </Card>
            ) : null}
            <LogStreamBox
              follow={follow}
              height={480}
              labels={{
                copy: t('containers.logs.copy'),
                follow: t('containers.logs.follow'),
                searchPlaceholder: t('containers.logs.searchPlaceholder'),
              }}
              lineCount={tail}
              lineCountOptions={LINE_COUNTS}
              lines={logs.lines}
              onCopy={() => {
                void copyLogs();
              }}
              onLineCountChange={(count) => setTail(count)}
              onSearchChange={setSearch}
              onToggleFollow={setFollow}
              search={search}
              testID="container-logs"
            />
            {logs.lines.length === 0 && !logs.error ? (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('containers.logs.empty')}
              </Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
