import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import {
  fetchFail2banBase,
  fetchFail2banIps,
  operateFail2ban,
  toolboxKeys,
  updateFail2banConfig,
  updateFail2banIps,
} from '../api/toolbox';
import type { Fail2banConfigKey, Fail2banList, Fail2banOperation } from '../api/types';
import { parseIpLines } from '../ip';

function paramOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

const SERVICE_TOAST_KEYS = {
  disable: 'toolbox.fail2ban.autoDisabled',
  enable: 'toolbox.fail2ban.autoEnabled',
  restart: 'toolbox.fail2ban.restarted',
  start: 'toolbox.fail2ban.started',
  stop: 'toolbox.fail2ban.serviceStopped',
} as const;

const DANGER_CONFIRM = {
  disable: {
    body: 'toolbox.fail2ban.confirmDisableAutoBody',
    confirm: 'toolbox.fail2ban.disableAuto',
    title: 'toolbox.fail2ban.confirmDisableAuto',
  },
  stop: {
    body: 'toolbox.fail2ban.confirmStopBody',
    confirm: 'toolbox.fail2ban.stop',
    title: 'toolbox.fail2ban.confirmStop',
  },
} as const;

export function Fail2banScreen() {
  const params = useLocalSearchParams<{
    ip?: string | string[];
    serverId?: string | string[];
  }>();
  const serverId = paramOf(params.serverId);
  const initialIp = paramOf(params.ip);
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();
  const { session, sessionQuery } = useServerSession(serverId);
  const [focused, setFocused] = useState(true);
  const [list, setList] = useState<Fail2banList>('banned');
  const [draft, setDraft] = useState(initialIp);
  const [saving, setSaving] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [pendingOp, setPendingOp] = useState<Fail2banOperation | null>(null);
  const [configDraft, setConfigDraft] = useState({ banTime: '', findTime: '', maxRetry: '' });
  const [configError, setConfigError] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const baseQuery = useQuery({
    enabled: session != null && focused,
    queryFn: () => fetchFail2banBase(session!),
    queryKey: toolboxKeys.fail2ban(serverId),
    retry: false,
  });
  const listQuery = useQuery({
    enabled: session != null && focused && baseQuery.data?.isExist === true,
    queryFn: () => fetchFail2banIps(session!, list),
    queryKey: toolboxKeys.fail2banList(serverId, list),
    retry: false,
  });

  useEffect(() => {
    if (listQuery.data != null) {
      setDraft((current) => {
        if (current.trim().length > 0 && initialIp.length > 0) {
          return current;
        }
        return listQuery.data.join('\n');
      });
    }
  }, [initialIp.length, listQuery.data]);

  useEffect(() => {
    const base = baseQuery.data;
    if (base == null) {
      return;
    }
    setConfigDraft({
      banTime: base.banTime,
      findTime: base.findTime,
      maxRetry: String(base.maxRetry),
    });
  }, [baseQuery.data]);

  const showToast = (message: string, tone: Tone) => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 2500);
  };

  const save = () => {
    if (session == null) {
      return;
    }
    const parsed = parseIpLines(draft);
    if (parsed.invalid.length > 0) {
      setFieldError(t('toolbox.fail2ban.invalidIp'));
      return;
    }
    setFieldError('');
    void confirm({
      cancelLabel: t('toolbox.fail2ban.cancel'),
      confirmLabel: t('toolbox.fail2ban.confirm'),
      description: t('toolbox.fail2ban.confirmBody'),
      onConfirm: async () => {
        setSaving(true);
        try {
          await updateFail2banIps(session, list, parsed.ips);
          await listQuery.refetch();
          showToast(t('toolbox.fail2ban.saved'), 'success');
        } catch {
          showToast(t('toolbox.fail2ban.saveFailed'), 'danger');
        } finally {
          setSaving(false);
        }
      },
      title: t('toolbox.fail2ban.confirmTitle', {
        name: t(list === 'banned' ? 'toolbox.fail2ban.blacklist' : 'toolbox.fail2ban.whitelist'),
      }),
      tone: list === 'banned' ? 'danger' : 'warning',
    });
  };

  const runService = async (operation: Fail2banOperation) => {
    if (session == null || pendingOp != null) {
      return;
    }
    setPendingOp(operation);
    try {
      await operateFail2ban(session, operation);
      await baseQuery.refetch();
      showToast(t(SERVICE_TOAST_KEYS[operation]), 'success');
    } catch {
      showToast(t('toolbox.fail2ban.operationFailed'), 'danger');
    } finally {
      setPendingOp(null);
    }
  };

  const requestService = (operation: Fail2banOperation) => {
    if (operation !== 'stop' && operation !== 'disable') {
      void runService(operation);
      return;
    }
    const copy = DANGER_CONFIRM[operation];
    void confirm({
      cancelLabel: t('toolbox.fail2ban.cancel'),
      confirmLabel: t(copy.confirm),
      description: t(copy.body),
      onConfirm: () => runService(operation),
      title: t(copy.title),
      tone: operation === 'stop' ? 'danger' : 'warning',
    });
  };

  const saveConfig = async () => {
    if (session == null || savingConfig || base == null) {
      return;
    }
    const items: { key: Fail2banConfigKey; value: string }[] = [];
    const maxRetry = configDraft.maxRetry.trim();
    const banTime = configDraft.banTime.trim();
    const findTime = configDraft.findTime.trim();
    if (!/^[1-9]\d*$/.test(maxRetry)) {
      setConfigError(t('toolbox.fail2ban.invalidMaxRetry'));
      return;
    }
    if (banTime.length === 0 || findTime.length === 0) {
      setConfigError(t('toolbox.fail2ban.invalidConfig'));
      return;
    }
    if (maxRetry !== String(base.maxRetry)) {
      items.push({ key: 'maxretry', value: maxRetry });
    }
    if (banTime !== base.banTime) {
      items.push({ key: 'bantime', value: banTime });
    }
    if (findTime !== base.findTime) {
      items.push({ key: 'findtime', value: findTime });
    }
    if (items.length === 0) {
      setConfigError('');
      return;
    }
    setConfigError('');
    setSavingConfig(true);
    try {
      for (const item of items) {
        await updateFail2banConfig(session, item.key, item.value);
      }
      await baseQuery.refetch();
      showToast(t('toolbox.fail2ban.configSaved'), 'success');
    } catch {
      showToast(t('toolbox.fail2ban.configFailed'), 'danger');
    } finally {
      setSavingConfig(false);
    }
  };

  const error = baseQuery.error ?? listQuery.error ?? sessionQuery.error;
  // A disabled TanStack query stays `isPending` forever; the IP list is only
  // queried once Fail2ban is installed, so don't let it drive the skeleton.
  const listLoading = baseQuery.data?.isExist === true && listQuery.isPending;
  const loading = (baseQuery.isPending || listLoading) && error == null;
  const base = baseQuery.data;

  return (
    <ScrollView
      contentContainerStyle={{
        gap: theme.spacing.cardGap,
        paddingBottom: insets.bottom + theme.spacing['6'],
        paddingHorizontal: theme.spacing.pageHorizontal,
        paddingTop: insets.top + theme.spacing['3'],
      }}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}
      testID="fail2ban-scroll"
    >
      <FeaturePageHeader
        onBack={() => router.back()}
        subtitle={t('toolbox.entries.fail2banDescription')}
        title={t('toolbox.fail2ban.title')}
      />
      {error != null ? (
        <ErrorState
          actionLabel={t('logs.reload')}
          message={
            error instanceof PanelRequestError
              ? error.panelError.message
              : t('toolbox.fail2ban.loadFailed')
          }
          onAction={() => {
            void baseQuery.refetch();
            void listQuery.refetch();
          }}
          title={t('toolbox.fail2ban.loadFailed')}
        />
      ) : null}
      {loading ? (
        <View style={{ gap: theme.spacing['3'] }}>
          <Skeleton height={180} radius={theme.radius.lg} />
          <Skeleton height={260} radius={theme.radius.lg} />
        </View>
      ) : null}
      {base != null ? (
        <Card>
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
                {t('toolbox.fail2ban.sshProtection')}
              </Text>
              <StatusChip
                label={t(
                  base.isExist
                    ? base.isActive
                      ? 'toolbox.fail2ban.running'
                      : 'toolbox.fail2ban.stopped'
                    : 'toolbox.fail2ban.notInstalled',
                )}
                tone={base.isActive ? 'success' : 'warning'}
              />
            </View>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('toolbox.fail2ban.version')}: {base.version || '—'}
            </Text>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('toolbox.fail2ban.maxRetry')}: {base.maxRetry} · {t('toolbox.fail2ban.banTime')}:{' '}
              {base.banTime || '—'} · {t('toolbox.fail2ban.findTime')}: {base.findTime || '—'}
            </Text>
            {base.isExist ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing['2'] }}>
                  {base.isActive ? (
                    <Button
                      disabled={pendingOp != null}
                      label={
                        pendingOp === 'stop'
                          ? t('toolbox.fail2ban.stopping')
                          : t('toolbox.fail2ban.stop')
                      }
                      loading={pendingOp === 'stop'}
                      onPress={() => requestService('stop')}
                      testID="fail2ban-stop"
                      variant="danger"
                    />
                  ) : (
                    <Button
                      disabled={pendingOp != null}
                      label={
                        pendingOp === 'start'
                          ? t('toolbox.fail2ban.starting')
                          : t('toolbox.fail2ban.start')
                      }
                      loading={pendingOp === 'start'}
                      onPress={() => requestService('start')}
                      testID="fail2ban-start"
                    />
                  )}
                  <Button
                    disabled={pendingOp != null || !base.isActive}
                    label={
                      pendingOp === 'restart'
                        ? t('toolbox.fail2ban.restarting')
                        : t('toolbox.fail2ban.restart')
                    }
                    loading={pendingOp === 'restart'}
                    onPress={() => requestService('restart')}
                    testID="fail2ban-restart"
                    variant="secondary"
                  />
                </View>
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing['3'],
                  }}
                >
                  <Text
                    style={{
                      ...textStyle(theme, 'bodyMedium'),
                      color: theme.color['text.primary'],
                      flex: 1,
                    }}
                  >
                    {t('toolbox.fail2ban.autoStart')}
                  </Text>
                  <Switch
                    accessibilityLabel={t('toolbox.fail2ban.autoStart')}
                    disabled={pendingOp != null}
                    onValueChange={(value) => requestService(value ? 'enable' : 'disable')}
                    testID="fail2ban-auto-start"
                    value={base.isEnable}
                  />
                </View>
              </>
            ) : (
              <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                {t('toolbox.fail2ban.notInstalledHint')}
              </Text>
            )}
          </View>
        </Card>
      ) : null}
      {base?.isExist === true ? (
        <Card testID="fail2ban-config-card">
          <View style={{ gap: theme.spacing['3'] }}>
            <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
              {t('toolbox.fail2ban.config')}
            </Text>
            <TextField
              keyboardType="number-pad"
              label={t('toolbox.fail2ban.maxRetry')}
              onChangeText={(value) => {
                setConfigDraft((current) => ({ ...current, maxRetry: value }));
                setConfigError('');
              }}
              testID="fail2ban-config-max-retry"
              value={configDraft.maxRetry}
            />
            <TextField
              hint={t('toolbox.fail2ban.timeHelp')}
              label={t('toolbox.fail2ban.banTime')}
              onChangeText={(value) => {
                setConfigDraft((current) => ({ ...current, banTime: value }));
                setConfigError('');
              }}
              placeholder="1h"
              testID="fail2ban-config-ban-time"
              value={configDraft.banTime}
            />
            <TextField
              hint={t('toolbox.fail2ban.timeHelp')}
              label={t('toolbox.fail2ban.findTime')}
              onChangeText={(value) => {
                setConfigDraft((current) => ({ ...current, findTime: value }));
                setConfigError('');
              }}
              placeholder="10m"
              testID="fail2ban-config-find-time"
              value={configDraft.findTime}
            />
            {configError.length > 0 ? (
              <Text
                style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
              >
                {configError}
              </Text>
            ) : null}
            <Button
              disabled={!base.isActive || savingConfig}
              label={
                savingConfig ? t('toolbox.fail2ban.savingConfig') : t('toolbox.fail2ban.saveConfig')
              }
              loading={savingConfig}
              onPress={() => void saveConfig()}
              testID="fail2ban-save-config"
            />
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('toolbox.fail2ban.configHelp')}
            </Text>
          </View>
        </Card>
      ) : null}
      {base?.isExist === true ? (
        <>
          <SegmentedControl
            onChange={(value) => {
              const next = value as Fail2banList;
              setList(next);
              setDraft('');
              setFieldError('');
            }}
            options={[
              { label: t('toolbox.fail2ban.blacklist'), value: 'banned' },
              { label: t('toolbox.fail2ban.whitelist'), value: 'ignore' },
            ]}
            testID="fail2ban-list-tabs"
            value={list}
          />
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t(
              list === 'banned'
                ? 'toolbox.fail2ban.blacklistDescription'
                : 'toolbox.fail2ban.whitelistDescription',
            )}
          </Text>
          <TextField
            error={fieldError}
            label={t(
              list === 'banned' ? 'toolbox.fail2ban.blacklist' : 'toolbox.fail2ban.whitelist',
            )}
            multiline
            numberOfLines={8}
            onChangeText={(value) => {
              setDraft(value);
              setFieldError('');
            }}
            placeholder={t('toolbox.fail2ban.ipPlaceholder')}
            testID="fail2ban-list-input"
            value={draft}
          />
          <Button
            disabled={!base.isActive || saving}
            label={saving ? t('toolbox.fail2ban.saving') : t('toolbox.fail2ban.save')}
            loading={saving}
            onPress={save}
            testID="fail2ban-save"
          />
        </>
      ) : null}
      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </ScrollView>
  );
}
