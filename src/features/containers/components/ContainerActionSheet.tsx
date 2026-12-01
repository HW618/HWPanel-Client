import { Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { containerStatus } from '@/core/status';
import { useAppTheme } from '@/core/theme';
import { StatusChip, textStyle } from '@/core/ui';

import type { ContainerAction, ContainerSummary } from '../api/types';
import { ActionMenuSheet, type ActionMenuItem } from './ActionMenuSheet';

const STATUS_KEY = {
  abnormal: 'status.container.abnormal',
  restarting: 'status.container.restarting',
  running: 'status.container.running',
  stopped: 'status.container.stopped',
} as const;

interface ContainerActionSheetProps {
  container: ContainerSummary | null;
  onClose: () => void;
  onAction: (action: ContainerAction) => void;
  onLogs: () => void;
}

export function ContainerActionSheet({
  container,
  onClose,
  onAction,
  onLogs,
}: ContainerActionSheetProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  if (container == null) {
    return null;
  }

  const status = containerStatus(container.state);
  const running = status.labelKey === 'running' || status.labelKey === 'restarting';
  const items: readonly ActionMenuItem[] = running
    ? [
        {
          key: 'stop',
          label: t('containers.detail.actions.stop'),
          subtitle: t('containers.actions.stopSubtitle'),
          testID: 'container-action-stop',
          type: 'stop',
        },
        {
          key: 'restart',
          label: t('containers.detail.actions.restart'),
          subtitle: t('containers.actions.restartSubtitle'),
          testID: 'container-action-restart',
          type: 'restart',
        },
        {
          key: 'logs',
          label: t('containers.logs.title'),
          subtitle: t('containers.actions.logsSubtitle'),
          testID: 'container-action-logs',
          type: 'logs',
        },
        {
          danger: true,
          key: 'remove',
          label: t('containers.detail.actions.delete'),
          subtitle: t('containers.actions.deleteSubtitle'),
          testID: 'container-action-remove',
          type: 'remove',
        },
      ]
    : [
        {
          key: 'start',
          label: t('containers.detail.actions.start'),
          subtitle: t('containers.actions.startSubtitle'),
          testID: 'container-action-start',
          type: 'start',
        },
        {
          key: 'logs',
          label: t('containers.logs.title'),
          subtitle: t('containers.actions.logsSubtitle'),
          testID: 'container-action-logs',
          type: 'logs',
        },
        {
          danger: true,
          key: 'remove',
          label: t('containers.detail.actions.delete'),
          subtitle: t('containers.actions.deleteSubtitle'),
          testID: 'container-action-remove',
          type: 'remove',
        },
      ];

  return (
    <ActionMenuSheet
      cancelLabel={t('containers.detail.delete.cancel')}
      cancelTestID="container-actions-cancel"
      items={items}
      onClose={onClose}
      onSelect={(key) => {
        onClose();
        if (key === 'logs') {
          onLogs();
          return;
        }
        onAction(key as ContainerAction);
      }}
      testID="container-actions-sheet"
      title={t('containers.actions.menu')}
    >
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
        <Text
          numberOfLines={1}
          style={{
            ...textStyle(theme, 'sectionTitle'),
            color: theme.color['text.primary'],
            flex: 1,
          }}
        >
          {container.name}
        </Text>
        <StatusChip label={t(STATUS_KEY[status.labelKey])} tone={status.tone} />
      </View>
      <Text
        numberOfLines={1}
        style={{ ...textStyle(theme, 'code'), color: theme.color['text.muted'] }}
      >
        {container.image}
      </Text>
    </ActionMenuSheet>
  );
}
