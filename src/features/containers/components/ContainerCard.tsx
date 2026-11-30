import { Text, View } from 'react-native';

import { containerStatus } from '@/core/status';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Button, Card, StatusChip, textStyle } from '@/core/ui';

import type { ContainerAction, ContainerSummary } from '../api/types';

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
  onAction: (action: ContainerAction) => void;
  onLogs: () => void;
  testID?: string;
}

export function ContainerCard({
  container,
  pending = null,
  onPress,
  onAction,
  onLogs,
  testID,
}: ContainerCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const status = containerStatus(container.state);
  const busy = pending != null;
  const running = status.labelKey === 'running' || status.labelKey === 'restarting';
  const ports =
    container.ports.length === 0
      ? t('containers.noPorts')
      : container.ports
          .map((port) => `${port.host} → ${port.container}/${port.protocol}`)
          .join(', ');

  return (
    <Card onPress={onPress} testID={testID}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
        <Text
          numberOfLines={1}
          style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'], flex: 1 }}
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
          marginTop: theme.spacing['2'],
        }}
      >
        {container.image}
      </Text>
      <Text
        numberOfLines={1}
        style={{
          ...textStyle(theme, 'caption'),
          color: theme.color['text.subtle'],
          marginTop: theme.spacing['1'],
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
            marginTop: theme.spacing['2'],
          }}
        >
          {`CPU ${container.stats.cpuPercent.toFixed(1)}% · ${container.stats.memMB.toFixed(1)} MB`}
        </Text>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          gap: theme.spacing['2'],
          marginTop: theme.spacing['3'],
        }}
      >
        <View style={{ flex: 1 }}>
          <Button
            fullWidth
            label={
              running ? t('containers.detail.actions.stop') : t('containers.detail.actions.start')
            }
            loading={pending === 'stop' || pending === 'start'}
            disabled={busy}
            onPress={() => onAction(running ? 'stop' : 'start')}
            testID={testID ? `${testID}-power` : undefined}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            fullWidth
            label={t('containers.detail.actions.restart')}
            loading={pending === 'restart'}
            disabled={busy}
            onPress={() => onAction('restart')}
            testID={testID ? `${testID}-restart` : undefined}
            variant="secondary"
          />
        </View>
        <View style={{ flex: 1.6 }}>
          <Button
            fullWidth
            label={t('containers.logs.title')}
            disabled={busy}
            onPress={onLogs}
            testID={testID ? `${testID}-logs` : undefined}
            variant="secondary"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            fullWidth
            label={t('containers.detail.actions.delete')}
            disabled={busy}
            onPress={() => onAction('remove')}
            testID={testID ? `${testID}-delete` : undefined}
            variant="danger"
          />
        </View>
      </View>
    </Card>
  );
}
