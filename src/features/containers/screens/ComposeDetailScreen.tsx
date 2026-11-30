import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { composeStatus, containerStatus } from '@/core/status';
import { useAppTheme } from '@/core/theme';
import {
  Card,
  ErrorState,
  IconButton,
  KeyValueCard,
  Skeleton,
  StatusChip,
  textStyle,
} from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { RefreshIcon } from '@/core/ui/icons/RefreshIcon';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import { useComposeDetail } from '../hooks/useComposeDetail';

const COMPOSE_STATUS_KEY = {
  partial: 'status.compose.partial',
  running: 'status.compose.running',
  stopped: 'status.compose.stopped',
} as const;

const CONTAINER_STATUS_KEY = {
  abnormal: 'status.container.abnormal',
  restarting: 'status.container.restarting',
  running: 'status.container.running',
  stopped: 'status.container.stopped',
} as const;

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Read-only compose overview; YAML editing, lifecycle and logs land in T09. */
export function ComposeDetailScreen() {
  const params = useLocalSearchParams<{
    serverId?: string | string[];
    id?: string | string[];
  }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const serverId = useActiveServerId(paramOf(params.serverId));
  const name = paramOf(params.id) ?? '';
  const [focused, setFocused] = useState(true);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const { listQuery, project } = useComposeDetail(serverId, name, focused);
  const error = listQuery.error;

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['6'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['2'],
        }}
        testID="compose-detail-scroll"
      >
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
            onPress={() => router.back()}
            testID="compose-detail-back"
          />
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'], flex: 1 }}
          >
            {t('containers.compose.detail.title')}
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
              void listQuery.refetch();
            }}
          />
        </View>

        {error != null && project == null ? (
          <Card>
            <ErrorState
              actionLabel={t('containers.retry')}
              message={
                error instanceof PanelRequestError
                  ? error.panelError.message
                  : t('containers.compose.error')
              }
              onAction={() => {
                void listQuery.refetch();
              }}
              title={t('containers.compose.error')}
            />
          </Card>
        ) : null}

        {project == null && listQuery.isPending ? (
          <View style={{ gap: theme.spacing.cardGap }} testID="compose-detail-loading">
            <Skeleton height={150} radius={theme.radius.lg} />
            <Skeleton height={150} radius={theme.radius.lg} />
          </View>
        ) : null}

        {project != null ? (
          <>
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
              <Text
                numberOfLines={1}
                style={{
                  ...textStyle(theme, 'bodyMedium'),
                  color: theme.color['text.primary'],
                  flex: 1,
                }}
              >
                {project.name}
              </Text>
              <StatusChip
                label={t(
                  COMPOSE_STATUS_KEY[composeStatus(project.running, project.total).labelKey],
                )}
                tone={composeStatus(project.running, project.total).tone}
              />
            </View>

            <KeyValueCard
              rows={[
                {
                  label: t('containers.compose.detail.workdir'),
                  mono: true,
                  value: project.workdir || '—',
                },
                {
                  label: t('containers.detail.state'),
                  value: t(
                    COMPOSE_STATUS_KEY[composeStatus(project.running, project.total).labelKey],
                  ),
                },
                {
                  label: t('containers.compose.count', {
                    running: project.running,
                    total: project.total,
                  }),
                  value: `${project.running}/${project.total}`,
                },
                ...(project.updatedAt.length > 0
                  ? [
                      {
                        label: t('containers.detail.createdAt'),
                        value: project.updatedAt,
                      },
                    ]
                  : []),
              ]}
              testID="compose-detail-info"
            />

            <KeyValueCard
              title={t('containers.compose.detail.files')}
              rows={
                project.paths.length === 0
                  ? [{ label: t('containers.compose.detail.files'), value: '—' }]
                  : project.paths.map((path, index) => ({
                      label: `${index + 1}`,
                      mono: true,
                      value: path,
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
                {t('containers.compose.detail.services')}
              </Text>
              {project.containers.length === 0 ? (
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {t('containers.compose.detail.emptyServices')}
                </Text>
              ) : (
                project.containers.map((container, index) => {
                  const status = containerStatus(container.state);
                  return (
                    <View
                      key={`${container.name}-${index}`}
                      style={{
                        alignItems: 'center',
                        borderTopColor: theme.color['border.hairline'],
                        borderTopWidth: index === 0 ? 0 : theme.borderWidth.hairline,
                        flexDirection: 'row',
                        gap: theme.spacing['2'],
                        paddingVertical: theme.spacing['2'],
                      }}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          ...textStyle(theme, 'body'),
                          color: theme.color['text.primary'],
                          flex: 1,
                        }}
                      >
                        {container.name}
                      </Text>
                      <StatusChip
                        label={t(CONTAINER_STATUS_KEY[status.labelKey])}
                        tone={status.tone}
                      />
                    </View>
                  );
                })
              )}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
