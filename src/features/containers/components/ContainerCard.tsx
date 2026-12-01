import { Pressable, Text, View } from 'react-native';

import { containerStatus } from '@/core/status';
import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Card, IconButton, StatusChip, textStyle } from '@/core/ui';

import type { ContainerAction, ContainerSummary } from '../api/types';
import { MoreDotsIcon } from './MoreDotsIcon';

const STATUS_KEY = {
  abnormal: 'status.container.abnormal',
  restarting: 'status.container.restarting',
  running: 'status.container.running',
  stopped: 'status.container.stopped',
} as const;

export interface ContainerCardProps {
  container: ContainerSummary;
  pending?: ContainerAction | null;
  onPress: () => void;
  onOpenActions: () => void;
  testID?: string;
}

export function ContainerCard({
  container,
  pending = null,
  onPress,
  onOpenActions,
  testID,
}: ContainerCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const status = containerStatus(container.state);
  const ports =
    container.ports.length === 0
      ? t('containers.noPorts')
      : container.ports
          .map((port) => `${port.host} → ${port.container}/${port.protocol}`)
          .join(', ');

  return (
    <Card padded={false}>
      <View style={{ flexDirection: 'row' }}>
        <Pressable
          accessibilityLabel={container.name}
          accessibilityRole="button"
          onPress={onPress}
          style={{
            flex: 1,
            gap: theme.spacing['1'],
            padding: theme.spacing.cardPadding,
            paddingRight: theme.spacing['1'],
          }}
          testID={testID}
        >
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
            <Text
              numberOfLines={1}
              style={{
                ...textStyle(theme, 'bodyMedium'),
                color: theme.color['text.primary'],
                flex: 1,
              }}
            >
              {container.name}
            </Text>
            {container.isFromCompose ? (
              <Text
                style={{
                  ...textStyle(theme, 'badge'),
                  color: theme.color['brand.onSoft'],
                }}
              >
                {t('containers.composeBadge')}
              </Text>
            ) : null}
            <StatusChip label={t(STATUS_KEY[status.labelKey])} tone={status.tone} />
          </View>

          <Text
            numberOfLines={1}
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['text.muted'],
              marginTop: theme.spacing['1'],
            }}
          >
            {container.image}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['text.subtle'],
            }}
          >
            {ports}
          </Text>

          {container.stats != null ? (
            <Text
              style={{
                ...textStyle(theme, 'caption'),
                color: theme.color['text.secondary'],
                fontVariant: ['tabular-nums'],
              }}
            >
              {`CPU ${container.stats.cpuPercent.toFixed(1)}% · ${container.stats.memMB.toFixed(1)} MB`}
            </Text>
          ) : null}
        </Pressable>
        <View
          style={{
            alignItems: 'center',
            justifyContent: 'flex-start',
            paddingRight: theme.spacing['1'],
            paddingTop: theme.spacing['1'],
            width: layoutConfig.touchTargetMin,
          }}
        >
          <IconButton
            accessibilityLabel={`${container.name} ${t('containers.actions.menu')}`}
            disabled={pending != null}
            icon={<MoreDotsIcon color={theme.color['text.muted']} size={theme.iconSize.md} />}
            onPress={onOpenActions}
            testID={testID ? `${testID}-actions` : undefined}
          />
        </View>
      </View>
    </Card>
  );
}
