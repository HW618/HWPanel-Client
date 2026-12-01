import { Pressable, Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Card,
  Chip,
  IconButton,
  MiniProgressBar,
  StatusChip,
  StatusDot,
  textStyle,
  type Tone,
} from '@/core/ui';

import type { PresenceStatus } from '../hooks/useServerPresence';
import type { ServerRecord } from '@/core/servers/types';

export interface ServerCardProps {
  server: ServerRecord;
  status: PresenceStatus;
  cpuPercent?: number;
  memPercent?: number;
  uptime?: string;
  containers?: { running: number; total: number };
  onPress: () => void;
  onMenu: () => void;
  testID?: string;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function ServerCard({
  server,
  status,
  cpuPercent,
  memPercent,
  uptime,
  containers,
  onPress,
  onMenu,
  testID,
}: ServerCardProps) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const offline = status === 'offline';
  const tone: Tone = status === 'online' ? 'success' : status === 'checking' ? 'brand' : 'neutral';
  const statusLabel =
    status === 'online'
      ? t('servers.status.online')
      : status === 'offline'
        ? t('servers.status.offline')
        : t('servers.status.checking');
  const authLabel =
    server.authMode === 'api-key'
      ? t('servers.card.authMode.api-key')
      : t('servers.card.authMode.password');
  const glyph = server.name.trim().slice(0, 2).toUpperCase();

  const onlineParts: string[] = [];
  if (uptime) {
    onlineParts.push(t('servers.card.uptime', { uptime }));
  }
  if (containers) {
    onlineParts.push(
      t('servers.card.containers', {
        running: containers.running,
        total: containers.total,
      }),
    );
  }

  const showMetrics = status === 'online' && cpuPercent !== undefined && memPercent !== undefined;

  return (
    <Card
      padded={false}
      style={offline ? { backgroundColor: theme.color['bg.surfaceMuted'] } : undefined}
      testID={testID}
    >
      <Pressable
        accessibilityLabel={server.name}
        accessibilityRole="button"
        onPress={onPress}
        style={{
          gap: theme.spacing['3'],
          padding: theme.spacing.cardPadding,
          paddingRight: layoutConfig.touchTargetMin,
        }}
      >
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['3'] }}>
          <View
            style={{
              alignItems: 'center',
              backgroundColor: theme.color['brand.primary'],
              borderRadius: theme.radius.md,
              height: layoutConfig.touchTargetMin,
              justifyContent: 'center',
              width: layoutConfig.touchTargetMin,
            }}
          >
            <Text
              style={{
                ...textStyle(theme, 'bodyMedium'),
                color: theme.color['text.onBrand'],
              }}
            >
              {glyph}
            </Text>
          </View>
          <View style={{ flex: 1, gap: theme.spacing['1'] }}>
            <Text
              numberOfLines={1}
              style={{
                ...textStyle(theme, 'sectionTitle'),
                color: theme.color['text.primary'],
              }}
            >
              {server.name}
            </Text>
            <Text
              numberOfLines={1}
              style={{
                ...textStyle(theme, 'code'),
                color: theme.color['text.muted'],
              }}
            >
              {server.endpoint}
            </Text>
          </View>
        </View>

        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: theme.spacing['2'],
          }}
        >
          <StatusDot tone={tone} />
          <StatusChip label={statusLabel} tone={tone} />
          {server.isDefault ? <Chip label={t('servers.card.default')} selected /> : null}
          {server.panelVersion ? <Chip label={server.panelVersion} /> : null}
          <Chip label={authLabel} />
        </View>

        {showMetrics ? (
          <View style={{ gap: theme.spacing['4'] }}>
            <View style={{ flexDirection: 'row', gap: theme.spacing['4'] }}>
              <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['text.muted'],
                    }}
                  >
                    {t('servers.card.cpu')}
                  </Text>
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['text.primary'],
                    }}
                  >
                    {Math.round(cpuPercent)}%
                  </Text>
                </View>
                <MiniProgressBar dimension="cpu" percent={cpuPercent} />
              </View>
              <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['text.muted'],
                    }}
                  >
                    {t('servers.card.memory')}
                  </Text>
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['text.primary'],
                    }}
                  >
                    {Math.round(memPercent)}%
                  </Text>
                </View>
                <MiniProgressBar dimension="memory" percent={memPercent} />
              </View>
            </View>
          </View>
        ) : null}

        {offline ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: theme.spacing['1'],
            }}
          >
            <Text
              style={{
                ...textStyle(theme, 'caption'),
                color: theme.color['text.muted'],
              }}
            >
              {server.lastSeenAt
                ? t('servers.card.lastOnline', { time: formatTime(server.lastSeenAt) })
                : t('servers.card.neverOnline')}
            </Text>
            {server.lastError ? (
              <>
                <Text
                  style={{
                    ...textStyle(theme, 'caption'),
                    color: theme.color['text.muted'],
                  }}
                >
                  ·
                </Text>
                <Text
                  style={{
                    ...textStyle(theme, 'caption'),
                    color: theme.color['text.muted'],
                  }}
                >
                  {server.lastError.message}
                </Text>
              </>
            ) : null}
          </View>
        ) : status === 'online' && onlineParts.length > 0 ? (
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['text.muted'],
            }}
          >
            {onlineParts.join(' · ')}
          </Text>
        ) : null}
      </Pressable>

      <View style={{ position: 'absolute', right: theme.spacing['1'], top: theme.spacing['1'] }}>
        <IconButton
          accessibilityLabel={t('servers.card.menu')}
          icon={
            <Text
              style={{
                ...textStyle(theme, 'sectionTitle'),
                color: theme.color['text.muted'],
              }}
            >
              ···
            </Text>
          }
          onPress={onMenu}
        />
      </View>
    </Card>
  );
}
