import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  FeaturePageHeader,
  FilterChipRail,
  SearchPill,
  Skeleton,
  StatusChip,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { useServerSession } from '@/features/servers/hooks/useServerSession';
import {
  fetchFail2banIps,
  fetchSshLogs,
  toolboxKeys,
  updateFail2banIps,
} from '@/features/toolbox/api/toolbox';
import type { SshLogStatus } from '@/features/toolbox/api/types';

function paramOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

const FILTERS: readonly SshLogStatus[] = ['All', 'Failed', 'Success'];

export function SshLogsScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const serverId = paramOf(params.serverId);
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();
  const queryClient = useQueryClient();
  const { session, sessionQuery } = useServerSession(serverId);
  const [focused, setFocused] = useState(true);
  const [status, setStatus] = useState<SshLogStatus>('All');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [banning, setBanning] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const logsQuery = useQuery({
    enabled: session != null && focused,
    queryFn: () => fetchSshLogs(session!, status, search),
    queryKey: toolboxKeys.sshLogs(serverId, status, search),
    retry: false,
    staleTime: 0,
  });

  const logs = useMemo(
    () =>
      (logsQuery.data ?? []).filter((entry) => {
        if (!search) {
          return true;
        }
        const needle = search.toLowerCase();
        return `${entry.user} ${entry.address} ${entry.area}`.toLowerCase().includes(needle);
      }),
    [logsQuery.data, search],
  );

  const showToast = (message: string, tone: Tone) => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 2400);
  };

  const ban = async (ip: string) => {
    if (session == null || ip.length === 0 || banning != null) {
      return;
    }
    setBanning(ip);
    try {
      const current = await fetchFail2banIps(session, 'banned');
      const next = current.includes(ip) ? current : [...current, ip];
      await updateFail2banIps(session, 'banned', next);
      await queryClient.invalidateQueries({
        queryKey: toolboxKeys.fail2banList(serverId, 'banned'),
      });
      showToast(t('logs.ssh.banned'), 'success');
    } catch {
      showToast(t('logs.ssh.banFailed'), 'danger');
    } finally {
      setBanning(null);
    }
  };

  const requestBan = (ip: string) => {
    if (banning != null) {
      return;
    }
    void confirm({
      cancelLabel: t('logs.ssh.cancel'),
      confirmLabel: t('logs.ssh.confirm'),
      description: t('logs.ssh.confirmBody', { ip }),
      onConfirm: () => ban(ip),
      title: t('logs.ssh.confirmTitle'),
      tone: 'danger',
    });
  };

  const error = logsQuery.error ?? sessionQuery.error;

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['6'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        keyboardShouldPersistTaps="handled"
        testID="ssh-logs-scroll"
      >
        <FeaturePageHeader
          onBack={() => router.back()}
          subtitle={t('logs.ssh.description')}
          title={t('logs.ssh.title')}
        />
        <SearchPill
          onChangeText={setSearchDraft}
          onSubmitEditing={() => setSearch(searchDraft.trim())}
          placeholder={t('logs.searchPlaceholder')}
          testID="ssh-logs-search"
          value={searchDraft}
        />
        <FilterChipRail
          onChange={(value) => setStatus(value as SshLogStatus)}
          options={FILTERS.map((value) => ({
            label: t(
              value === 'All'
                ? 'logs.ssh.all'
                : value === 'Failed'
                  ? 'logs.ssh.failed'
                  : 'logs.ssh.success',
            ),
            value,
          }))}
          testID="ssh-logs-filter"
          value={status}
        />

        {error != null ? (
          <ErrorState
            actionLabel={t('logs.reload')}
            message={
              error instanceof PanelRequestError ? error.panelError.message : t('logs.ssh.empty')
            }
            onAction={() => void logsQuery.refetch()}
            title={t('logs.ssh.title')}
          />
        ) : null}

        {logsQuery.isPending && error == null ? (
          <View style={{ gap: theme.spacing['3'] }}>
            <Skeleton height={142} radius={theme.radius.lg} />
            <Skeleton height={142} radius={theme.radius.lg} />
          </View>
        ) : null}

        {logsQuery.isSuccess && logs.length === 0 ? (
          <EmptyState title={t('logs.ssh.empty')} />
        ) : null}

        {logs.map((entry) => {
          const failed = entry.status === 'Failed';
          return (
            <Card key={entry.id} testID={`ssh-log-${entry.id}`}>
              <View style={{ gap: theme.spacing['2'] }}>
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing['2'],
                  }}
                >
                  <Text
                    style={{
                      ...textStyle(theme, 'bodyMedium'),
                      color: theme.color['text.primary'],
                      flex: 1,
                    }}
                  >
                    {entry.user || '—'}
                  </Text>
                  <StatusChip
                    label={t(failed ? 'logs.ssh.failed' : 'logs.ssh.success')}
                    tone={failed ? 'danger' : 'success'}
                  />
                </View>
                <Text
                  style={{
                    ...textStyle(theme, 'code'),
                    color: theme.color['text.secondary'],
                  }}
                >
                  {entry.address || '—'}
                  {entry.port ? `:${entry.port}` : ''}
                </Text>
                <Text
                  style={{
                    ...textStyle(theme, 'caption'),
                    color: theme.color['text.muted'],
                  }}
                >
                  {entry.date} · {entry.authMode || '—'} · {entry.area || '—'}
                </Text>
                {entry.message ? (
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['text.subtle'],
                    }}
                  >
                    {entry.message}
                  </Text>
                ) : null}
                {failed && entry.address ? (
                  <Button
                    disabled={banning != null}
                    label={banning === entry.address ? t('logs.ssh.banning') : t('logs.ssh.ban')}
                    loading={banning === entry.address}
                    onPress={() => requestBan(entry.address)}
                    testID={`ssh-log-ban-${entry.id}`}
                    variant="danger"
                  />
                ) : null}
              </View>
            </Card>
          );
        })}
      </ScrollView>
      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </View>
  );
}
