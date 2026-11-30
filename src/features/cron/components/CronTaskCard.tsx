import { Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { cronRunStatus, cronStatus } from '@/core/status';
import { useAppTheme } from '@/core/theme';
import { Button, Card, StatusChip, Switch, textStyle } from '@/core/ui';

import type { CronTranslate } from '@/core/cron/humanize';

import type { CronTask } from '../api/types';
import { cronTypeLabel, scheduleText } from '../labels';

export type CronPendingAction = 'delete' | 'run' | 'stop' | 'toggle';

export interface CronTaskCardProps {
  task: CronTask;
  pending: CronPendingAction | null;
  onDelete: () => void;
  onHistory: () => void;
  onRun: () => void;
  onStop: () => void;
  onToggle: (enabled: boolean) => void;
}

export function CronTaskCard({
  task,
  pending,
  onDelete,
  onHistory,
  onRun,
  onStop,
  onToggle,
}: CronTaskCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const tr = t as unknown as CronTranslate;

  const status = task.running
    ? { labelKey: 'running' as const, tone: 'warning' as const }
    : cronStatus(task.status);
  const lastRun = cronRunStatus(task.lastRecordStatus);

  return (
    <Card onPress={onHistory} testID={`cron-card-${task.id}`}>
      <View style={{ gap: theme.spacing['2'] }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
          <Text
            numberOfLines={1}
            style={{
              ...textStyle(theme, 'cardTitle'),
              color: theme.color['text.primary'],
              flex: 1,
            }}
          >
            {task.name}
          </Text>
          <StatusChip
            label={t(`status.cron.${status.labelKey}`)}
            testID={`cron-status-${task.id}`}
            tone={status.tone}
          />
        </View>

        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {cronTypeLabel(task.type, tr)} · {scheduleText(task.spec, tr)}
        </Text>

        <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
          <Text
            style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'], flex: 1 }}
          >
            {task.lastRecordTime.length > 0
              ? t('cron.list.lastRun', { time: task.lastRecordTime })
              : t('status.cronRun.never')}
          </Text>
          {task.lastRecordStatus.length > 0 ? (
            <StatusChip label={t(`status.cronRun.${lastRun.labelKey}`)} tone={lastRun.tone} />
          ) : null}
        </View>

        <View
          style={{
            alignItems: 'center',
            borderTopColor: theme.color['border.hairline'],
            borderTopWidth: theme.borderWidth.hairline,
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: theme.spacing['2'],
            paddingTop: theme.spacing['2'],
          }}
        >
          <Switch
            accessibilityLabel={task.enabled ? t('cron.list.disable') : t('cron.list.enable')}
            disabled={task.running || pending != null}
            onValueChange={onToggle}
            testID={`cron-switch-${task.id}`}
            value={task.enabled}
          />
          {task.running ? (
            <Button
              label={t('cron.actions.stop')}
              loading={pending === 'stop'}
              onPress={onStop}
              testID={`cron-stop-${task.id}`}
              variant="warning"
            />
          ) : (
            <Button
              label={t('cron.actions.run')}
              loading={pending === 'run'}
              onPress={onRun}
              testID={`cron-run-${task.id}`}
              variant="secondary"
            />
          )}
          <Button
            label={t('cron.actions.delete')}
            loading={pending === 'delete'}
            onPress={onDelete}
            testID={`cron-delete-${task.id}`}
            variant="danger"
          />
        </View>
      </View>
    </Card>
  );
}
