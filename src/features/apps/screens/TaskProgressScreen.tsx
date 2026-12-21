import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  IconButton,
  LogStreamBox,
  StatusChip,
  textStyle,
  type Tone,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';

import { appKeys } from '../api/apps';
import { useTaskProgress } from '../hooks/useTaskProgress';

function paramOf(value: string | string[] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value;
  return first ?? '';
}

const STATUS_TONE: Record<string, Tone> = {
  failed: 'danger',
  running: 'warning',
  success: 'success',
};

export function TaskProgressScreen() {
  const params = useLocalSearchParams<{
    appName?: string | string[];
    serverId?: string | string[];
    taskId?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const serverId = paramOf(params.serverId);
  const taskId = paramOf(params.taskId);
  const appName = paramOf(params.appName);

  const { lines, readError, retry, retrying, status } = useTaskProgress(serverId, taskId);
  const [follow, setFollow] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (status === 'success' && serverId.length > 0) {
      void queryClient.invalidateQueries({ queryKey: appKeys.installed(serverId) });
    }
  }, [queryClient, serverId, status]);

  const copy = useCallback(() => {
    if (lines.length > 0) {
      void Clipboard.setStringAsync(lines.join('\n'));
    }
  }, [lines]);

  const leave = () => {
    router.navigate({
      pathname: '/(tabs)/apps',
      params: { mode: status === 'success' ? 'installed' : 'store', serverId },
    });
  };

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
        testID="task-progress-scroll"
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
            accessibilityLabel={t('apps.task.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.lg}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={leave}
            testID="task-back"
          />
        </View>

        <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
          {t('apps.task.title')}
        </Text>

        <Card testID="task-status-card">
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: theme.spacing['2'],
              justifyContent: 'space-between',
            }}
          >
            <View style={{ flex: 1, gap: theme.spacing['1'] }}>
              <Text
                numberOfLines={1}
                style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
              >
                {appName.length > 0 ? appName : taskId}
              </Text>
              <Text
                numberOfLines={1}
                style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
              >
                {t('apps.task.taskId')} {taskId}
              </Text>
            </View>
            <StatusChip
              label={t(`apps.task.status.${status}`)}
              testID="task-status"
              tone={STATUS_TONE[status] ?? 'neutral'}
            />
          </View>

          {status === 'success' ? (
            <Text
              style={{
                ...textStyle(theme, 'caption'),
                color: theme.color['text.secondary'],
                marginTop: theme.spacing['2'],
              }}
              testID="task-success-hint"
            >
              {t('apps.task.successHint')}
            </Text>
          ) : null}
          {status === 'failed' ? (
            <Text
              style={{
                ...textStyle(theme, 'caption'),
                color: theme.color['status.danger'],
                marginTop: theme.spacing['2'],
              }}
              testID="task-failed-hint"
            >
              {t('apps.task.failedHint')}
            </Text>
          ) : null}
          {status === 'running' && readError != null ? (
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: theme.spacing['2'],
                marginTop: theme.spacing['2'],
              }}
              testID="task-read-error"
            >
              <Text
                style={{
                  ...textStyle(theme, 'caption'),
                  color: retrying ? theme.color['status.warning'] : theme.color['status.danger'],
                  flex: 1,
                }}
              >
                {readError instanceof PanelRequestError
                  ? readError.panelError.message
                  : t('errors.network')}
              </Text>
              {!retrying ? (
                <Button
                  label={t('apps.retry')}
                  onPress={retry}
                  testID="task-retry"
                  variant="secondary"
                />
              ) : null}
            </View>
          ) : null}
        </Card>

        <LogStreamBox
          follow={follow}
          labels={{
            copy: t('apps.task.copy'),
            follow: t('apps.task.follow'),
            searchPlaceholder: t('apps.task.searchPlaceholder'),
          }}
          lines={lines}
          onCopy={copy}
          onSearchChange={setSearch}
          onToggleFollow={setFollow}
          search={search}
          testID="task-log"
        />
      </ScrollView>

      <View
        style={{
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          paddingBottom: insets.bottom + theme.spacing['3'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: theme.spacing['3'],
        }}
      >
        <Button
          fullWidth
          label={status === 'success' ? t('apps.task.viewInstalled') : t('apps.task.backToStore')}
          onPress={leave}
          testID="task-action"
          variant={status === 'success' ? 'primary' : 'secondary'}
        />
      </View>
    </View>
  );
}
