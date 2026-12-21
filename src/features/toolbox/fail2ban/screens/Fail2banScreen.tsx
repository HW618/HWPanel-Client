import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  SegmentedControl,
  Skeleton,
  StatusChip,
  Switch,
  TextField,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { SERVERS_QUERY_KEY, listServers } from '@/features/servers/api/serverRegistry';
import { ServerSwitchPill } from '@/features/servers/components/ServerSwitchPill';
import { SwitchServerSheet } from '@/features/servers/components/SwitchServerSheet';
import { setActiveServerId, useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import type { Fail2banListKind, Fail2banServiceOperation } from '../api/types';
import { isIpInList } from '../batch';
import { useFail2ban, useFail2banWrites } from '../hooks/useFail2ban';
import { addIp, isValidIp, removeIp } from '../ip';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function Fail2banScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    addIp?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const { server } = useServerSession(serverId);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });
  const { banned, base, ignore } = useFail2ban(serverId, true);
  const { changeList, operate, pending, pendingOperation } = useFail2banWrites(serverId);

  const [tab, setTab] = useState<Fail2banListKind>('banned');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draftIp, setDraftIp] = useState('');
  const [draftError, setDraftError] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useEffect(() => {
    if (toast == null) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  // M4: a failed SSH login can hand its source IP straight to the blacklist.
  const initialIp = paramOf(params.addIp);
  useEffect(() => {
    if (initialIp == null || !isValidIp(initialIp)) {
      return;
    }
    setTab('banned');
    setDraftIp(initialIp);
    setDraftError(null);
    setSheetOpen(true);
  }, [initialIp]);

  const info = base.data ?? null;
  const list = tab === 'banned' ? banned : ignore;
  const otherList = tab === 'banned' ? ignore : banned;
  const ips = list.data ?? [];
  const otherIps = otherList.data ?? [];
  const listTitle = tab === 'banned' ? t('toolbox.fail2ban.black') : t('toolbox.fail2ban.white');

  const showResult = (result: { ok: boolean; stale?: boolean }) => {
    if (!result.ok) {
      setToast({ message: t('toolbox.fail2ban.saveFailed'), tone: 'danger' });
      return false;
    }
    if (result.stale) {
      setToast({ message: t('toolbox.fail2ban.saveStale'), tone: 'warning' });
      return true;
    }
    setToast({ message: t('toolbox.fail2ban.saved'), tone: 'success' });
    return true;
  };

  const openAdd = () => {
    setDraftIp('');
    setDraftError(null);
    setSheetOpen(true);
  };

  const submitAdd = async () => {
    const value = draftIp.trim();
    if (!isValidIp(value)) {
      setDraftError(t('toolbox.fail2ban.ipInvalid'));
      return;
    }
    if (ips.includes(value)) {
      setDraftError(t('toolbox.fail2ban.ipDuplicate'));
      return;
    }
    if (otherIps.includes(value)) {
      setDraftError(t('toolbox.fail2ban.ipOtherList'));
      return;
    }
    const accepted = await confirm({
      cancelLabel: t('toolbox.fail2ban.cancel'),
      confirmLabel: t('toolbox.fail2ban.addConfirm'),
      description: t('toolbox.fail2ban.addConfirmBody', { ip: value, list: listTitle }),
      title: t('toolbox.fail2ban.addConfirmTitle', { list: listTitle }),
      tone: 'warning',
    });
    if (accepted == null) {
      return;
    }
    const write = await changeList(tab, (current, other) =>
      isIpInList(value, other)
        ? { skip: 'other-list' }
        : isIpInList(value, current)
          ? { skip: 'duplicate' }
          : { next: addIp(current, value) },
    );
    if (write.skipped === 'other-list') {
      setDraftError(t('toolbox.fail2ban.ipOtherList'));
      void otherList.refetch();
      return;
    }
    if (write.skipped === 'duplicate') {
      setDraftError(t('toolbox.fail2ban.ipDuplicate'));
      void list.refetch();
      return;
    }
    if (showResult(write)) {
      setSheetOpen(false);
    }
  };

  const askRemove = async (ip: string) => {
    const result = await confirm({
      cancelLabel: t('toolbox.fail2ban.cancel'),
      confirmLabel: t('toolbox.fail2ban.removeConfirm'),
      description:
        tab === 'banned'
          ? t('toolbox.fail2ban.removeBlackBody')
          : t('toolbox.fail2ban.removeWhiteBody'),
      title: t('toolbox.fail2ban.removeTitle', { ip }),
      tone: 'warning',
    });
    if (result == null) {
      return;
    }
    const write = await changeList(tab, (current) => {
      const next = removeIp(current, ip);
      return next.length === current.length ? { skip: 'missing' } : { next };
    });
    if (write.skipped === 'missing') {
      setToast({ message: t('toolbox.fail2ban.saveStale'), tone: 'warning' });
      void list.refetch();
      return;
    }
    showResult(write);
  };

  const askService = async (operation: Fail2banServiceOperation) => {
    if (operation === 'stop') {
      const result = await confirm({
        cancelLabel: t('toolbox.fail2ban.cancel'),
        confirmLabel: t('toolbox.fail2ban.stop'),
        description: t('toolbox.fail2ban.stopConfirmBody'),
        title: t('toolbox.fail2ban.stopConfirmTitle'),
        tone: 'danger',
      });
      if (result == null) {
        return;
      }
    }
    const write = await operate(operation);
    if (!write.ok) {
      setToast({ message: t('toolbox.fail2ban.serviceError'), tone: 'danger' });
      return;
    }
    if (write.stale) {
      setToast({ message: t('toolbox.fail2ban.serviceStale'), tone: 'warning' });
      return;
    }
    setToast({ message: t('toolbox.fail2ban.serviceUpdated'), tone: 'success' });
  };

  const row = (label: string, value: string, testID: string) => (
    <View
      key={testID}
      style={{
        alignItems: 'center',
        borderTopColor: theme.color['border.hairline'],
        borderTopWidth: theme.borderWidth.hairline,
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingTop: theme.spacing['2'],
      }}
      testID={testID}
    >
      <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.secondary'] }}>
        {label}
      </Text>
      <Text
        numberOfLines={1}
        style={{
          ...textStyle(theme, 'bodyMedium'),
          color: theme.color['text.primary'],
          flexShrink: 1,
          marginLeft: theme.spacing['3'],
          textAlign: 'right',
        }}
      >
        {value}
      </Text>
    </View>
  );

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="fail2ban-scroll"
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
            accessibilityLabel={t('toolbox.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.lg}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
            testID="fail2ban-back"
          />
          <ServerSwitchPill
            name={server?.name ?? ''}
            onPress={() => setSwitcherOpen(true)}
            online={base.error == null}
            testID="fail2ban-server-pill"
          />
          <View style={{ flex: 1 }} />
          <IconButton
            accessibilityLabel={t('toolbox.refresh')}
            icon={
              <RefreshIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => {
              void base.refetch();
              void banned.refetch();
              void ignore.refetch();
            }}
            testID="fail2ban-refresh"
          />
        </View>

        <View style={{ gap: theme.spacing['1'] }}>
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('toolbox.fail2ban.title')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('toolbox.fail2ban.subtitle')}
          </Text>
        </View>

        {base.isPending ? (
          <View style={{ gap: theme.spacing['3'] }} testID="fail2ban-loading">
            <Skeleton height={120} radius={theme.radius.lg} />
            <Skeleton height={120} radius={theme.radius.lg} />
          </View>
        ) : null}

        {base.isError && info == null ? (
          <ErrorState
            actionLabel={t('toolbox.fail2ban.retry')}
            message={t('toolbox.fail2ban.loadError')}
            onAction={() => {
              void base.refetch();
            }}
            testID="fail2ban-error"
            title={t('toolbox.fail2ban.loadError')}
          />
        ) : null}

        {info != null ? (
          <>
            <Card testID="fail2ban-service">
              <View style={{ gap: theme.spacing['2'] }}>
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text
                    style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
                  >
                    {t('toolbox.fail2ban.service')}
                  </Text>
                  <StatusChip
                    label={
                      !info.isExist
                        ? t('toolbox.fail2ban.notInstalled')
                        : info.isActive
                          ? t('toolbox.fail2ban.running')
                          : t('toolbox.fail2ban.stopped')
                    }
                    testID="fail2ban-status"
                    tone={!info.isExist ? 'neutral' : info.isActive ? 'success' : 'warning'}
                  />
                </View>

                {!info.isExist ? (
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                    testID="fail2ban-missing"
                  >
                    {t('toolbox.fail2ban.notInstalledBody')}
                  </Text>
                ) : (
                  <>
                    {row(
                      t('toolbox.fail2ban.version'),
                      info.version.length > 0 && info.version !== '-'
                        ? info.version
                        : t('toolbox.fail2ban.none'),
                      'fail2ban-version',
                    )}
                    {row(
                      t('toolbox.fail2ban.port'),
                      info.port > 0 ? String(info.port) : t('toolbox.fail2ban.none'),
                      'fail2ban-port',
                    )}
                    {row(
                      t('toolbox.fail2ban.maxRetry'),
                      info.maxRetry > 0 ? String(info.maxRetry) : t('toolbox.fail2ban.none'),
                      'fail2ban-max-retry',
                    )}
                    {row(
                      t('toolbox.fail2ban.banTime'),
                      info.banTime.length > 0 ? info.banTime : t('toolbox.fail2ban.none'),
                      'fail2ban-ban-time',
                    )}
                    {row(
                      t('toolbox.fail2ban.findTime'),
                      info.findTime.length > 0 ? info.findTime : t('toolbox.fail2ban.none'),
                      'fail2ban-find-time',
                    )}
                    {row(
                      t('toolbox.fail2ban.banAction'),
                      info.banAction.length > 0 ? info.banAction : t('toolbox.fail2ban.none'),
                      'fail2ban-ban-action',
                    )}
                    {row(
                      t('toolbox.fail2ban.logPath'),
                      info.logPath.length > 0 ? info.logPath : t('toolbox.fail2ban.none'),
                      'fail2ban-log-path',
                    )}
                    <View
                      style={{
                        alignItems: 'center',
                        borderTopColor: theme.color['border.hairline'],
                        borderTopWidth: theme.borderWidth.hairline,
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        paddingTop: theme.spacing['2'],
                      }}
                      testID="fail2ban-auto-start"
                    >
                      <Text
                        style={{ ...textStyle(theme, 'body'), color: theme.color['text.secondary'] }}
                      >
                        {t('toolbox.fail2ban.autoStart')}
                      </Text>
                      <Switch
                        accessibilityLabel={t('toolbox.fail2ban.autoStart')}
                        disabled={pending}
                        onValueChange={(next) => {
                          void askService(next ? 'enable' : 'disable');
                        }}
                        testID="fail2ban-auto-start-switch"
                        value={info.isEnable}
                      />
                    </View>
                    {info.isActive ? (
                      <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
                        <View style={{ flex: 1 }}>
                          <Button
                            disabled={pending}
                            fullWidth
                            label={t('toolbox.fail2ban.restart')}
                            loading={pendingOperation === 'restart'}
                            onPress={() => {
                              void askService('restart');
                            }}
                            testID="fail2ban-service-restart"
                            variant="secondary"
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Button
                            disabled={pending}
                            fullWidth
                            label={t('toolbox.fail2ban.stop')}
                            loading={pendingOperation === 'stop'}
                            onPress={() => {
                              void askService('stop');
                            }}
                            testID="fail2ban-service-stop"
                            variant="danger"
                          />
                        </View>
                      </View>
                    ) : (
                      <Button
                        disabled={pending}
                        fullWidth
                        label={t('toolbox.fail2ban.start')}
                        loading={pending}
                        onPress={() => {
                          void askService('start');
                        }}
                        testID="fail2ban-service-start"
                        variant="primary"
                      />
                    )}
                  </>
                )}
              </View>
            </Card>

            {info.isExist && info.isActive ? (
              <>
                <SegmentedControl
                  onChange={(value) => setTab(value as Fail2banListKind)}
                  options={[
                    {
                      label: `${t('toolbox.fail2ban.black')} ${banned.data?.length ?? 0}`,
                      value: 'banned',
                    },
                    {
                      label: `${t('toolbox.fail2ban.white')} ${ignore.data?.length ?? 0}`,
                      value: 'ignore',
                    },
                  ]}
                  testID="fail2ban-tabs"
                  value={tab}
                />

                <Text
                  style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                  testID="fail2ban-list-desc"
                >
                  {tab === 'banned'
                    ? t('toolbox.fail2ban.blackDesc')
                    : t('toolbox.fail2ban.whiteDesc')}
                </Text>

                <Card testID="fail2ban-list">
                  <View style={{ gap: theme.spacing['2'] }}>
                    <View
                      style={{
                        alignItems: 'center',
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                      }}
                    >
                      <Text
                        style={{
                          ...textStyle(theme, 'cardTitle'),
                          color: theme.color['text.primary'],
                        }}
                      >
                        {listTitle}
                      </Text>
                      <Button
                        disabled={pending || banned.data == null || ignore.data == null}
                        label={t('toolbox.fail2ban.add')}
                        onPress={openAdd}
                        testID="fail2ban-add"
                        variant="ghost"
                      />
                    </View>

                    {list.isPending ? (
                      <Skeleton height={64} radius={theme.radius.sm} testID="fail2ban-list-loading" />
                    ) : null}

                    {list.isError ? (
                      <View style={{ gap: theme.spacing['2'] }} testID="fail2ban-list-error">
                        <Text
                          style={{
                            ...textStyle(theme, 'caption'),
                            color: theme.color['status.danger'],
                          }}
                        >
                          {t('toolbox.fail2ban.listError')}
                        </Text>
                        <Button
                          label={t('toolbox.fail2ban.retry')}
                          onPress={() => {
                            void list.refetch();
                          }}
                          testID="fail2ban-list-retry"
                          variant="secondary"
                        />
                      </View>
                    ) : null}

                    {list.data != null && ips.length === 0 ? (
                      <EmptyState
                        description={
                          tab === 'banned'
                            ? t('toolbox.fail2ban.blackEmptyBody')
                            : t('toolbox.fail2ban.whiteEmptyBody')
                        }
                        testID="fail2ban-list-empty"
                        title={
                          tab === 'banned'
                            ? t('toolbox.fail2ban.blackEmpty')
                            : t('toolbox.fail2ban.whiteEmpty')
                        }
                      />
                    ) : null}

                    {ips.map((ip) => (
                      <View
                        key={ip}
                        style={{
                          alignItems: 'center',
                          borderTopColor: theme.color['border.hairline'],
                          borderTopWidth: theme.borderWidth.hairline,
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          paddingTop: theme.spacing['2'],
                        }}
                        testID={`fail2ban-row-${ip}`}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            ...textStyle(theme, 'code'),
                            color: theme.color['text.primary'],
                            flex: 1,
                          }}
                        >
                          {ip}
                        </Text>
                        <Button
                          disabled={pending}
                          label={t('toolbox.fail2ban.remove')}
                          onPress={() => {
                            void askRemove(ip);
                          }}
                          testID={`fail2ban-remove-${ip}`}
                          variant="ghost"
                        />
                      </View>
                    ))}
                  </View>
                </Card>

                <Button
                  fullWidth
                  label={t('toolbox.fail2ban.viewSshLogs')}
                  onPress={() =>
                    router.navigate({
                      pathname: '/(tabs)/logs',
                      params: { serverId, source: 'ssh-login' },
                    })
                  }
                  testID="fail2ban-view-logs"
                  variant="secondary"
                />
              </>
            ) : null}

            <Banner
              message={t('toolbox.fail2ban.manageNote')}
              testID="fail2ban-note"
              tone="info"
            />
          </>
        ) : null}
      </ScrollView>

      <BottomSheet
        onClose={() => setSheetOpen(false)}
        testID="fail2ban-add-sheet"
        title={t('toolbox.fail2ban.addTitle', { list: listTitle })}
        visible={sheetOpen}
      >
        <View style={{ gap: theme.spacing['3'] }}>
          <TextField
            autoCapitalize="none"
            error={draftError ?? undefined}
            label={t('toolbox.fail2ban.ipLabel')}
            monospace
            onChangeText={(value) => {
              setDraftIp(value);
              setDraftError(null);
            }}
            placeholder={t('toolbox.fail2ban.ipPlaceholder')}
            testID="fail2ban-ip"
            value={draftIp}
          />
          <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
            <View style={{ flex: 1 }}>
              <Button
                disabled={pending}
                fullWidth
                label={t('toolbox.fail2ban.cancel')}
                onPress={() => setSheetOpen(false)}
                testID="fail2ban-add-cancel"
                variant="secondary"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                disabled={pending || draftIp.trim().length === 0}
                fullWidth
                label={t('toolbox.fail2ban.addConfirm')}
                loading={pending}
                onPress={() => {
                  void submitAdd();
                }}
                testID="fail2ban-add-confirm"
                variant="primary"
              />
            </View>
          </View>
        </View>
      </BottomSheet>

      <SwitchServerSheet
        currentId={serverId}
        onAdd={() => {
          setSwitcherOpen(false);
          router.push('/servers/connect');
        }}
        onClose={() => setSwitcherOpen(false)}
        onSelect={(nextId) => {
          setActiveServerId(nextId);
          setSwitcherOpen(false);
          router.replace({ pathname: '/toolbox/fail2ban', params: { serverId: nextId } });
        }}
        onViewAll={() => {
          setSwitcherOpen(false);
          router.push('/servers');
        }}
        servers={serversQuery.data ?? []}
        visible={switcherOpen}
      />

      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
