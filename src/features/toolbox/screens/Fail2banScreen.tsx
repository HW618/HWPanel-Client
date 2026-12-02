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
  toolboxKeys,
  updateFail2banIps,
} from '../api/toolbox';
import type { Fail2banList } from '../api/types';
import { parseIpLines } from '../ip';

function paramOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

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
    enabled: session != null && focused,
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

  const error = baseQuery.error ?? listQuery.error ?? sessionQuery.error;
  const loading = (baseQuery.isPending || listQuery.isPending) && error == null;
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
              {base.banTime} · {t('toolbox.fail2ban.findTime')}: {base.findTime}
            </Text>
          </View>
        </Card>
      ) : null}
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
        label={t(list === 'banned' ? 'toolbox.fail2ban.blacklist' : 'toolbox.fail2ban.whitelist')}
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
        disabled={!base?.isActive || saving}
        label={saving ? t('toolbox.fail2ban.saving') : t('toolbox.fail2ban.save')}
        loading={saving}
        onPress={save}
        testID="fail2ban-save"
      />
      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </ScrollView>
  );
}
