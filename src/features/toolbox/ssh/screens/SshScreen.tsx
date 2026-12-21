import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Banner,
  Button,
  Card,
  ErrorState,
  IconButton,
  Skeleton,
  StatusDot,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import type { SshLoginLog } from '@/features/logs/api/types';
import { SERVERS_QUERY_KEY, listServers } from '@/features/servers/api/serverRegistry';
import { ServerSwitchPill } from '@/features/servers/components/ServerSwitchPill';
import { SwitchServerSheet } from '@/features/servers/components/SwitchServerSheet';
import { setActiveServerId, useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { isValidIp } from '../../fail2ban/ip';
import { useSshService } from '../hooks/useSshService';
import { useSshStatus } from '../hooks/useSshStatus';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function SshScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const { server } = useServerSession(serverId);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });
  const { logins, status } = useSshStatus(serverId, true);
  const { operate, pending: servicePending } = useSshService(serverId);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useEffect(() => {
    if (toast == null) {
      return;
    }
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const askService = async (operation: 'start' | 'stop') => {
    if (operation === 'stop') {
      const result = await confirm({
        cancelLabel: t('common.cancel'),
        confirmLabel: t('toolbox.ssh.stopService'),
        description: t('toolbox.ssh.stopConfirmBody'),
        title: t('toolbox.ssh.stopConfirmTitle'),
        tone: 'danger',
      });
      if (result == null) {
        return;
      }
    }
    const write = await operate(operation);
    if (!write.ok) {
      setToast({ message: t('toolbox.ssh.serviceError'), tone: 'danger' });
      return;
    }
    if (write.stale) {
      setToast({ message: t('toolbox.ssh.serviceError'), tone: 'warning' });
      return;
    }
    setToast({ message: t('toolbox.ssh.serviceUpdated'), tone: 'success' });
  };

  const authText = (value: string): string => {
    if (value === 'yes') {
      return t('toolbox.ssh.on');
    }
    if (value === 'no') {
      return t('toolbox.ssh.off');
    }
    return value.length > 0 ? value : t('toolbox.ssh.none');
  };

  const resultText = (item: SshLoginLog): string => {
    if (item.status === 'Success') {
      return t('toolbox.ssh.success');
    }
    if (item.status === 'Failed') {
      return t('toolbox.ssh.failed');
    }
    return item.status.length > 0 ? item.status : t('toolbox.ssh.none');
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

  const disabledOperation = (label: string, testID: string) => (
    <View key={testID} style={{ gap: theme.spacing['1'] }}>
      <Button disabled fullWidth label={label} testID={testID} variant="secondary" />
    </View>
  );

  const data = status.data ?? null;
  const statusLabel =
    data == null
      ? ''
      : !data.isExist
        ? t('toolbox.ssh.unavailable')
        : data.isActive
          ? t('toolbox.ssh.running')
          : t('toolbox.ssh.stopped');
  const statusTone = data == null ? 'warning' : !data.isExist ? 'danger' : data.isActive ? 'success' : 'warning';

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="ssh-scroll"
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
            testID="ssh-back"
          />
          <ServerSwitchPill
            name={server?.name ?? ''}
            onPress={() => setSheetOpen(true)}
            online={status.error == null}
            testID="ssh-server-pill"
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
              void status.refetch();
              void logins.refetch();
            }}
            testID="ssh-refresh"
          />
        </View>

        <View style={{ gap: theme.spacing['1'] }}>
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('toolbox.ssh.title')}
          </Text>
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('toolbox.ssh.subtitle')}
          </Text>
        </View>

        <Banner message={t('toolbox.ssh.readOnly')} testID="ssh-read-only" tone="info" />

        {status.isPending ? (
          <View style={{ gap: theme.spacing['3'] }} testID="ssh-loading">
            <Skeleton height={120} radius={theme.radius.lg} />
            <Skeleton height={120} radius={theme.radius.lg} />
          </View>
        ) : null}

        {status.isError && data == null ? (
          <ErrorState
            actionLabel={t('toolbox.retry')}
            message={t('toolbox.ssh.loadError')}
            onAction={() => {
              void status.refetch();
            }}
            testID="ssh-error"
            title={t('toolbox.ssh.loadError')}
          />
        ) : null}

        {data != null ? (
          <>
            <Card testID="ssh-service">
              <View style={{ gap: theme.spacing['2'] }}>
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing['2'],
                  }}
                >
                  <StatusDot tone={statusTone} />
                  <Text
                    style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
                    testID="ssh-status-label"
                  >
                    {statusLabel}
                  </Text>
                </View>

                {!data.isExist ? (
                  <>
                    <Text
                      style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                      testID="ssh-missing"
                    >
                      {t('toolbox.ssh.missingBody')}
                    </Text>
                    {data.message.length > 0 ? (
                      <Text
                        style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                        testID="ssh-message"
                      >
                        {data.message}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <>
                    {data.message.length > 0 ? (
                      <Text
                        style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                        testID="ssh-message"
                      >
                        {data.message}
                      </Text>
                    ) : null}

                    {row(
                      t('toolbox.ssh.autoStart'),
                      data.autoStart ? t('toolbox.ssh.on') : t('toolbox.ssh.off'),
                      'ssh-auto-start',
                    )}
                    {row(t('toolbox.ssh.port'), data.port || t('toolbox.ssh.none'), 'ssh-port')}
                    {row(
                      t('toolbox.ssh.listenAddress'),
                      data.listenAddress || t('toolbox.ssh.notSpecified'),
                      'ssh-listen-address',
                    )}
                    {row(
                      t('toolbox.ssh.currentUser'),
                      data.currentUser || t('toolbox.ssh.none'),
                      'ssh-current-user',
                    )}

                    {data.isActive ? (
                      <Button
                        disabled={servicePending}
                        fullWidth
                        label={t('toolbox.ssh.stopService')}
                        loading={servicePending}
                        onPress={() => {
                          void askService('stop');
                        }}
                        testID="ssh-service-stop"
                        variant="secondary"
                      />
                    ) : (
                      <Button
                        disabled={servicePending}
                        fullWidth
                        label={t('toolbox.ssh.startService')}
                        loading={servicePending}
                        onPress={() => {
                          void askService('start');
                        }}
                        testID="ssh-service-start"
                        variant="primary"
                      />
                    )}
                  </>
                )}
              </View>
            </Card>

            {data.isExist ? (
              <Card testID="ssh-auth">
                <View style={{ gap: theme.spacing['2'] }}>
                  <Text
                    style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
                  >
                    {t('toolbox.ssh.auth')}
                  </Text>
                  {row(t('toolbox.ssh.pubkey'), authText(data.pubkeyAuthentication), 'ssh-pubkey')}
                  {row(t('toolbox.ssh.password'), authText(data.passwordAuthentication), 'ssh-password')}
                  {row(t('toolbox.ssh.rootLogin'), authText(data.permitRootLogin), 'ssh-root-login')}
                  {row(t('toolbox.ssh.useDns'), authText(data.useDNS), 'ssh-use-dns')}
                </View>
              </Card>
            ) : null}
          </>
        ) : null}

        {data != null && data.isExist ? (
          <Card testID="ssh-disabled-ops">
            <View style={{ gap: theme.spacing['2'] }}>
              <Text
                style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
              >
                {t('toolbox.ssh.disabledOps')}
              </Text>
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('toolbox.ssh.disabledNote')}
              </Text>
              {disabledOperation(t('toolbox.ssh.changePort'), 'ssh-op-port')}
              {disabledOperation(t('toolbox.ssh.disablePubkey'), 'ssh-op-pubkey')}
              {disabledOperation(t('toolbox.ssh.editConfig'), 'ssh-op-config')}
            </View>
          </Card>
        ) : null}

        <Card testID="ssh-logins">
          <View style={{ gap: theme.spacing['2'] }}>
            <Text
              style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
            >
              {t('toolbox.ssh.recent')}
            </Text>

            {logins.isPending ? (
              <Skeleton height={64} radius={theme.radius.sm} testID="ssh-logins-loading" />
            ) : null}

            {logins.isError ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.danger'] }}
                testID="ssh-logins-error"
              >
                {t('toolbox.ssh.loginError')}
              </Text>
            ) : null}

            {logins.data != null && logins.data.items.length === 0 ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                testID="ssh-logins-empty"
              >
                {t('toolbox.ssh.recentEmpty')}
              </Text>
            ) : null}

            {logins.data?.items.map((item) => (
              <View
                key={`${item.date}-${item.user}-${item.address}`}
                style={{
                  borderTopColor: theme.color['border.hairline'],
                  borderTopWidth: theme.borderWidth.hairline,
                  gap: theme.spacing['1'],
                  paddingTop: theme.spacing['2'],
                }}
                testID="ssh-login-row"
              >
                <View
                  style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      ...textStyle(theme, 'bodyMedium'),
                      color: theme.color['text.primary'],
                      flex: 1,
                    }}
                  >
                    {item.user || t('toolbox.ssh.none')}
                  </Text>
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color:
                        item.status === 'Failed'
                          ? theme.color['status.danger']
                          : theme.color['text.muted'],
                    }}
                  >
                    {resultText(item)}
                  </Text>
                </View>
                <View
                  style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['text.muted'],
                      flex: 1,
                    }}
                  >
                    {item.address || t('toolbox.ssh.none')}
                    {' · '}
                    {item.authMode || t('toolbox.ssh.none')}
                  </Text>
                  <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
                    {item.date}
                  </Text>
                </View>
                {item.status === 'Failed' && isValidIp(item.address) ? (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Button
                      label={t('toolbox.ssh.ban')}
                      onPress={() =>
                        router.push({
                          pathname: '/toolbox/fail2ban',
                          params: { addIp: item.address, serverId },
                        })
                      }
                      testID={`ssh-ban-${item.address}`}
                      variant="ghost"
                    />
                  </View>
                ) : null}
              </View>
            ))}

            <Button
              fullWidth
              label={t('toolbox.ssh.viewAll')}
              onPress={() =>
                router.navigate({
                  pathname: '/(tabs)/logs',
                  params: { serverId, source: 'ssh-login' },
                })
              }
              testID="ssh-view-all"
              variant="ghost"
            />
          </View>
        </Card>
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
          router.replace({ pathname: '/toolbox/ssh', params: { serverId: nextId } });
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
