import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { appStatus } from '@/core/status';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  BottomSheet,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  IconButton,
  KeyValueCard,
  Skeleton,
  StatusChip,
  Toast,
  textStyle,
  useDangerConfirm,
  type KeyValueRow,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';

import { operateApp, type OperateAppInput } from '../api/apps';
import { createTaskId } from '../api/taskId';
import type { AppOperation } from '../api/types';
import { useInstalledApp } from '../hooks/useInstalledApp';
import { useUpgradeVersions } from '../hooks/useAppDetail';

function paramOf(value: string | string[] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value;
  return first ?? '';
}

type ToastKey = (typeof OP_TOAST_KEYS)[keyof typeof OP_TOAST_KEYS];

const OP_TOAST_KEYS = {
  restart: 'apps.toast.restarted',
  start: 'apps.toast.started',
  stop: 'apps.toast.stopped',
} as const;

export function InstalledAppDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[]; serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();

  const serverId = paramOf(params.serverId);
  const installId = Number(paramOf(params.id));
  const [focused, setFocused] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeVersion, setUpgradeVersion] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const { app, listQuery, paramsQuery, refresh, session, sessionQuery } = useInstalledApp(
    serverId,
    installId,
    focused,
  );
  const upgrades = useUpgradeVersions(serverId, installId, upgradeOpen);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const runOperation = useCallback(
    async (operate: AppOperation, toastKey?: ToastKey): Promise<boolean> => {
      if (session == null || app == null || pending != null) {
        return false;
      }
      setPending(operate);
      try {
        await operateApp(session, { installId: app.id, operate, taskId: createTaskId() });
        await refresh();
        if (toastKey != null) {
          setToast({ message: t(toastKey), tone: 'success' });
        }
        return true;
      } catch {
        setToast({ message: t('apps.toast.failed'), tone: 'danger' });
        return false;
      } finally {
        setPending(null);
      }
    },
    [app, pending, refresh, session, t],
  );

  const runLifecycle = (operate: 'restart' | 'start' | 'stop') => {
    void runOperation(operate, OP_TOAST_KEYS[operate]);
  };

  const startUpgrade = async () => {
    if (session == null || app == null || upgradeVersion == null || pending != null) {
      return;
    }
    setUpgradeOpen(false);
    setPending('upgrade');
    try {
      const taskId = createTaskId();
      await operateApp(session, {
        detailId: upgradeVersion,
        installId: app.id,
        operate: 'upgrade',
        taskId,
      });
      router.push({
        pathname: '/(tabs)/apps/tasks/[taskId]',
        params: { appName: app.name, serverId, taskId },
      });
    } catch {
      setToast({ message: t('apps.toast.failed'), tone: 'danger' });
    } finally {
      setPending(null);
    }
  };

  const confirmUninstall = () => {
    if (app == null) {
      return;
    }
    void confirm({
      cancelLabel: t('apps.uninstall.cancel'),
      checkboxes: [
        { key: 'deleteData', label: t('apps.uninstall.deleteData') },
        { key: 'deleteImage', label: t('apps.uninstall.deleteImage') },
      ],
      confirmLabel: t('apps.uninstall.confirm'),
      description: t('apps.uninstall.description', { name: app.name, version: app.version }),
      onConfirm: async (checked) => {
        if (session == null) {
          throw new Error('no session');
        }
        const input: OperateAppInput = {
          installId: app.id,
          operate: 'delete',
          taskId: createTaskId(),
        };
        if (checked.deleteData === true) {
          input.deleteBackup = true;
        }
        if (checked.deleteImage === true) {
          input.deleteImage = true;
        }
        try {
          await operateApp(session, input);
          await refresh();
          router.back();
        } catch (error) {
          setToast({ message: t('apps.toast.failed'), tone: 'danger' });
          throw error;
        }
      },
      title: t('apps.uninstall.title'),
      tone: 'danger',
    });
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
      await paramsQuery.refetch();
    } finally {
      setRefreshing(false);
    }
  }, [paramsQuery, refresh]);

  const error = listQuery.error ?? paramsQuery.error ?? sessionQuery.error;
  const loading = listQuery.isPending && error == null;
  const gone = listQuery.isSuccess && app == null;

  const rows: KeyValueRow[] = app
    ? [
        { label: t('apps.detailPage.app'), value: app.appName || app.appKey },
        { label: t('apps.detailPage.version'), value: app.version },
        {
          label: t('apps.detailPage.status'),
          value: t(`status.app.${appStatus(app.status).labelKey}`),
        },
        ...(app.httpPort > 0
          ? [{ label: t('apps.detailPage.port'), value: String(app.httpPort) }]
          : []),
        ...(app.path.length > 0 ? [{ label: t('apps.detailPage.path'), value: app.path }] : []),
        ...(app.container.length > 0
          ? [{ label: t('apps.detailPage.container'), value: app.container }]
          : []),
        ...(app.createdAt.length > 0
          ? [{ label: t('apps.detailPage.createdAt'), value: app.createdAt }]
          : []),
      ]
    : [];

  const running = app != null && app.status.toLowerCase() === 'running';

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
        testID="installed-detail-scroll"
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
            accessibilityLabel={t('apps.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.lg}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
            testID="installed-detail-back"
          />
          <View style={{ flex: 1 }} />
          <IconButton
            accessibilityLabel={t('apps.refresh')}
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
            testID="installed-detail-refresh"
          />
        </View>

        {error != null ? (
          <ErrorState
            actionLabel={t('apps.retry')}
            message={
              error instanceof PanelRequestError
                ? error.panelError.message
                : t('apps.detailPage.error')
            }
            onAction={() => {
              void onRefresh();
            }}
            testID="installed-detail-error"
            title={t('apps.detailPage.error')}
          />
        ) : null}

        {loading ? (
          <View style={{ gap: theme.spacing['3'] }} testID="installed-detail-loading">
            <Skeleton height={120} radius={theme.radius.lg} />
            <Skeleton height={160} radius={theme.radius.lg} />
          </View>
        ) : null}

        {gone ? (
          <EmptyState
            description={t('apps.detailPage.goneBody')}
            testID="installed-detail-gone"
            title={t('apps.detailPage.goneTitle')}
          />
        ) : null}

        {app != null ? (
          <>
            <Card testID="installed-detail-summary">
              <View style={{ gap: theme.spacing['2'] }}>
                <View
                  style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      ...textStyle(theme, 'navTitle'),
                      color: theme.color['text.primary'],
                      flex: 1,
                    }}
                  >
                    {app.name}
                  </Text>
                  <StatusChip
                    label={t(`status.app.${appStatus(app.status, app.canUpdate).labelKey}`)}
                    testID="installed-detail-status"
                    tone={appStatus(app.status, app.canUpdate).tone}
                  />
                </View>
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {app.appName || app.appKey} · {app.version}
                </Text>
              </View>
            </Card>

            <KeyValueCard
              rows={rows}
              testID="installed-detail-info"
              title={t('apps.detailPage.info')}
            />

            <Card testID="installed-detail-params">
              <Text
                style={{
                  ...textStyle(theme, 'cardTitle'),
                  color: theme.color['text.primary'],
                  marginBottom: theme.spacing['2'],
                }}
              >
                {t('apps.detailPage.params')}
              </Text>
              {(paramsQuery.data ?? []).length === 0 ? (
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {t('apps.detailPage.noParams')}
                </Text>
              ) : (
                (paramsQuery.data ?? []).map((param) => {
                  const hidden = param.sensitive && revealed[param.key] !== true;
                  return (
                    <View
                      key={param.key}
                      style={{
                        borderTopColor: theme.color['border.hairline'],
                        borderTopWidth: theme.borderWidth.hairline,
                        gap: theme.spacing['1'],
                        paddingVertical: theme.spacing['2'],
                      }}
                    >
                      <Text
                        style={{
                          ...textStyle(theme, 'caption'),
                          color: theme.color['text.muted'],
                        }}
                      >
                        {param.label}
                      </Text>
                      <View
                        style={{
                          alignItems: 'center',
                          flexDirection: 'row',
                          gap: theme.spacing['2'],
                        }}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            ...textStyle(theme, param.sensitive ? 'bodyMedium' : 'body'),
                            color: theme.color['text.primary'],
                            flex: 1,
                          }}
                          testID={`installed-param-${param.key}`}
                        >
                          {hidden ? '••••••••' : param.value}
                        </Text>
                        {param.sensitive ? (
                          <Pressable
                            accessibilityRole="button"
                            onPress={() =>
                              setRevealed((previous) => ({
                                ...previous,
                                [param.key]: hidden,
                              }))
                            }
                            testID={`installed-param-toggle-${param.key}`}
                          >
                            <Text
                              style={{
                                ...textStyle(theme, 'caption'),
                                color: theme.color['brand.primary'],
                              }}
                            >
                              {hidden
                                ? t('apps.detailPage.showParam')
                                : t('apps.detailPage.hideParam')}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                })
              )}
            </Card>

            <Card testID="installed-detail-actions">
              <Text
                style={{
                  ...textStyle(theme, 'cardTitle'),
                  color: theme.color['text.primary'],
                  marginBottom: theme.spacing['3'],
                }}
              >
                {t('apps.detailPage.actions')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing['2'] }}>
                {running ? (
                  <Button
                    disabled={pending != null}
                    label={t('apps.operations.stop')}
                    loading={pending === 'stop'}
                    onPress={() => runLifecycle('stop')}
                    testID="installed-stop"
                    variant="secondary"
                  />
                ) : (
                  <Button
                    disabled={pending != null}
                    label={t('apps.operations.start')}
                    loading={pending === 'start'}
                    onPress={() => runLifecycle('start')}
                    testID="installed-start"
                    variant="secondary"
                  />
                )}
                <Button
                  disabled={pending != null}
                  label={t('apps.operations.restart')}
                  loading={pending === 'restart'}
                  onPress={() => runLifecycle('restart')}
                  testID="installed-restart"
                  variant="secondary"
                />
                <Button
                  disabled={!app.canUpdate || pending != null}
                  label={t('apps.operations.upgrade')}
                  onPress={() => {
                    setUpgradeOpen(true);
                    setUpgradeVersion(null);
                  }}
                  testID="installed-upgrade"
                  variant="primary"
                />
                <Button
                  disabled={pending != null}
                  label={t('apps.operations.uninstall')}
                  onPress={confirmUninstall}
                  testID="installed-uninstall"
                  variant="danger"
                />
              </View>
            </Card>
          </>
        ) : null}
      </ScrollView>

      <BottomSheet
        onClose={() => setUpgradeOpen(false)}
        testID="upgrade-sheet"
        title={t('apps.upgrade.title')}
        visible={upgradeOpen}
      >
        <View style={{ gap: theme.spacing['3'] }}>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('apps.upgrade.current', { version: app?.version ?? '' })}
          </Text>

          {upgrades.isPending ? (
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('apps.upgrade.loading')}
            </Text>
          ) : null}

          {upgrades.isError ? (
            <Text
              style={{ ...textStyle(theme, 'caption'), color: theme.color['status.danger'] }}
              testID="upgrade-error"
            >
              {t('apps.upgrade.loadFailed')}
            </Text>
          ) : null}

          {upgrades.isSuccess && (upgrades.data ?? []).length === 0 ? (
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('apps.upgrade.latest')}
            </Text>
          ) : null}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing['2'] }}>
            {(upgrades.data ?? []).map((item) => (
              <Chip
                key={`${item.detailId}-${item.version}`}
                label={item.version}
                onPress={() => setUpgradeVersion(item.detailId)}
                selected={upgradeVersion === item.detailId}
                testID={`upgrade-version-${item.version}`}
              />
            ))}
          </View>

          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('apps.upgrade.note')}
          </Text>

          <Button
            disabled={upgradeVersion == null || pending != null}
            fullWidth
            label={t('apps.upgrade.confirm')}
            loading={pending === 'upgrade'}
            onPress={() => {
              void startUpgrade();
            }}
            testID="upgrade-confirm"
          />
        </View>
      </BottomSheet>

      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
