import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  ErrorState,
  FeaturePageHeader,
  Skeleton,
  StatusChip,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { fetchSshInfo, operateSsh, toolboxKeys } from '../api/toolbox';

function paramOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

export function SshSettingsScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const serverId = paramOf(params.serverId);
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();
  const { session, sessionQuery } = useServerSession(serverId);
  const [focused, setFocused] = useState(true);
  const [pending, setPending] = useState<'start' | 'stop' | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const infoQuery = useQuery({
    enabled: session != null && focused,
    queryFn: () => fetchSshInfo(session!),
    queryKey: toolboxKeys.ssh(serverId),
    retry: false,
  });

  const showToast = (message: string, tone: Tone) => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 2500);
  };

  const operate = async (operation: 'start' | 'stop') => {
    if (session == null) {
      return;
    }
    setPending(operation);
    try {
      await operateSsh(session, operation);
      await infoQuery.refetch();
      showToast(
        t(operation === 'start' ? 'toolbox.ssh.successEnabled' : 'toolbox.ssh.successDisabled'),
        'success',
      );
    } catch {
      showToast(t('toolbox.ssh.failed'), 'danger');
    } finally {
      setPending(null);
    }
  };

  const requestToggle = () => {
    const active = infoQuery.data?.isActive === true;
    void confirm({
      cancelLabel: t('toolbox.fail2ban.cancel'),
      confirmLabel: t(active ? 'toolbox.ssh.disable' : 'toolbox.ssh.enable'),
      description: t(active ? 'toolbox.ssh.confirmDisableBody' : 'toolbox.ssh.confirmEnableBody'),
      onConfirm: () => operate(active ? 'stop' : 'start'),
      title: t(active ? 'toolbox.ssh.confirmDisable' : 'toolbox.ssh.confirmEnable'),
      tone: active ? 'danger' : 'warning',
    });
  };

  const error = infoQuery.error ?? sessionQuery.error;
  const info = infoQuery.data;

  return (
    <ScrollView
      contentContainerStyle={{
        gap: theme.spacing.cardGap,
        paddingBottom: insets.bottom + theme.spacing['6'],
        paddingHorizontal: theme.spacing.pageHorizontal,
        paddingTop: insets.top + theme.spacing['3'],
      }}
      style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}
      testID="ssh-settings-scroll"
    >
      <FeaturePageHeader
        onBack={() => router.back()}
        subtitle={t('toolbox.entries.sshDescription')}
        title={t('toolbox.ssh.title')}
      />
      <Card testID="ssh-management-actions">
        <View style={{ gap: theme.spacing['3'] }}>
          <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
            {t('toolbox.ssh.related')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing['2'] }}>
            <Button
              label={t('toolbox.ssh.viewLogs')}
              onPress={() => router.push({ pathname: '/(tabs)/logs/ssh', params: { serverId } })}
              testID="ssh-open-logs"
              variant="secondary"
            />
            <Button
              label={t('toolbox.ssh.manageBlacklist')}
              onPress={() =>
                router.push({ pathname: '/(tabs)/toolbox/fail2ban', params: { serverId } })
              }
              testID="ssh-open-fail2ban"
              variant="secondary"
            />
          </View>
        </View>
      </Card>
      {error != null ? (
        <ErrorState
          actionLabel={t('logs.reload')}
          message={
            error instanceof PanelRequestError
              ? error.panelError.message
              : t('toolbox.ssh.loadFailed')
          }
          onAction={() => void infoQuery.refetch()}
          title={t('toolbox.ssh.loadFailed')}
        />
      ) : null}
      {infoQuery.isPending && error == null ? (
        <Skeleton height={260} radius={theme.radius.lg} />
      ) : null}
      {info != null ? (
        <Card testID="ssh-settings-card">
          <View style={{ gap: theme.spacing['3'] }}>
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: theme.spacing['2'],
              }}
            >
              <Text
                style={{
                  ...textStyle(theme, 'sectionTitle'),
                  color: theme.color['text.primary'],
                  flex: 1,
                }}
              >
                {t('toolbox.ssh.status')}
              </Text>
              <StatusChip
                label={t(
                  info.isExist
                    ? info.isActive
                      ? 'toolbox.ssh.running'
                      : 'toolbox.ssh.stopped'
                    : 'toolbox.ssh.unavailable',
                )}
                tone={info.isActive ? 'success' : 'warning'}
              />
            </View>
            <InfoRow label={t('toolbox.ssh.port')} value={info.port || '—'} />
            <InfoRow label={t('toolbox.ssh.address')} value={info.listenAddress || '—'} />
            <InfoRow label={t('toolbox.ssh.rootLogin')} value={info.permitRootLogin || '—'} />
            <InfoRow
              label={t('toolbox.ssh.passwordAuth')}
              value={info.passwordAuthentication || '—'}
            />
            <InfoRow label={t('toolbox.ssh.keyAuth')} value={info.pubkeyAuthentication || '—'} />
            {info.message ? (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {info.message}
              </Text>
            ) : null}
            <Button
              disabled={!info.isExist || pending != null}
              label={
                pending === 'start'
                  ? t('toolbox.ssh.enabling')
                  : pending === 'stop'
                    ? t('toolbox.ssh.disabling')
                    : t(info.isActive ? 'toolbox.ssh.disable' : 'toolbox.ssh.enable')
              }
              loading={pending != null}
              onPress={requestToggle}
              testID="ssh-toggle-service"
              variant={info.isActive ? 'danger' : 'primary'}
            />
          </View>
        </Card>
      ) : null}
      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </ScrollView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  const theme = useAppTheme();
  return (
    <View
      style={{
        alignItems: 'flex-start',
        borderBottomColor: theme.color['border.hairline'],
        borderBottomWidth: theme.borderWidth.hairline,
        flexDirection: 'row',
        gap: theme.spacing['3'],
        paddingBottom: theme.spacing['2'],
      }}
    >
      <Text style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.muted'] }}>
        {label}
      </Text>
      <Text
        selectable
        style={{
          ...textStyle(theme, 'code'),
          color: theme.color['text.primary'],
          flex: 1,
          textAlign: 'right',
        }}
      >
        {value}
      </Text>
    </View>
  );
}
