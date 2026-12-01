import { Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { composeStatus } from '@/core/status';
import { useAppTheme } from '@/core/theme';
import { StatusChip, textStyle } from '@/core/ui';

import type { ComposeSummary } from '../api/types';
import { ActionMenuSheet, type ActionMenuItem } from './ActionMenuSheet';

const STATUS_KEY = {
  partial: 'status.compose.partial',
  running: 'status.compose.running',
  stopped: 'status.compose.stopped',
} as const;

export type ComposeMenuAction = 'restart' | 'rebuild' | 'delete';

interface ComposeActionSheetProps {
  project: ComposeSummary | null;
  onAction: (action: ComposeMenuAction) => void;
  onClose: () => void;
  onEditYaml: () => void;
  onLogs: () => void;
}

export function ComposeActionSheet({
  project,
  onAction,
  onClose,
  onEditYaml,
  onLogs,
}: ComposeActionSheetProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  if (project == null) {
    return null;
  }

  const status = composeStatus(project.running, project.total);
  const items: readonly ActionMenuItem[] = [
    {
      key: 'restart',
      label: t('containers.compose.actions.restart'),
      subtitle: t('containers.compose.menu.restartSubtitle'),
      testID: 'compose-action-restart',
      type: 'restart',
    },
    {
      key: 'rebuild',
      label: t('containers.compose.actions.rebuild'),
      subtitle: t('containers.compose.menu.rebuildSubtitle'),
      testID: 'compose-action-rebuild',
      type: 'rebuild',
    },
    {
      key: 'edit',
      label: t('containers.compose.actions.editYaml'),
      subtitle: t('containers.compose.menu.editSubtitle'),
      testID: 'compose-action-edit-yaml',
      type: 'edit',
    },
    {
      key: 'logs',
      label: t('containers.compose.tabs.logs'),
      subtitle: t('containers.compose.menu.logsSubtitle'),
      testID: 'compose-action-logs',
      type: 'logs',
    },
    {
      danger: true,
      key: 'delete',
      label: t('containers.compose.actions.delete'),
      subtitle: t('containers.compose.menu.deleteSubtitle'),
      testID: 'compose-action-delete',
      type: 'remove',
    },
  ];

  return (
    <ActionMenuSheet
      cancelLabel={t('containers.compose.confirm.cancel')}
      cancelTestID="compose-actions-cancel"
      items={items}
      onClose={onClose}
      onSelect={(key) => {
        onClose();
        if (key === 'edit') {
          onEditYaml();
          return;
        }
        if (key === 'logs') {
          onLogs();
          return;
        }
        onAction(key as ComposeMenuAction);
      }}
      testID="compose-actions-sheet"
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
          {project.name}
        </Text>
        <StatusChip label={t(STATUS_KEY[status.labelKey])} tone={status.tone} />
      </View>
      <Text
        numberOfLines={1}
        style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
      >
        {t('containers.compose.count', { running: project.running, total: project.total })}
      </Text>
    </ActionMenuSheet>
  );
}
