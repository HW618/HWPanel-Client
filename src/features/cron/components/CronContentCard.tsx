import { Text, View } from 'react-native';

import type { CronTranslate } from '@/core/cron/humanize';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Card, KeyValueCard, textStyle, type KeyValueRow } from '@/core/ui';

import type { CronTaskDetail } from '../api/types';
import { cronTypeLabel } from '../labels';

export function cronContentRows(
  detail: CronTaskDetail,
  targetName: string,
  t: CronTranslate,
): KeyValueRow[] {
  const rows: KeyValueRow[] = [
    {
      label: t('cron.schedule.mode'),
      value: cronTypeLabel(detail.type, t),
    },
  ];
  const target = targetName.length > 0 ? targetName : `#${detail.downloadAccountID}`;
  switch (detail.type) {
    case 'shell':
      if (detail.containerName.length > 0) {
        rows.push({ label: t('cron.schedule.container'), value: detail.containerName });
        rows.push({ label: t('cron.schedule.command'), value: detail.command });
      } else {
        rows.push({ label: t('cron.schedule.executor'), value: detail.executor });
      }
      rows.push({
        label: t('cron.schedule.user'),
        value: detail.user.length > 0 ? detail.user : t('cron.schedule.defaultUser'),
      });
      rows.push({ label: t('cron.schedule.timeout'), value: String(detail.timeout) });
      rows.push({ label: t('cron.schedule.retry'), value: String(detail.retryTimes) });
      break;
    case 'cleanLog':
      rows.push({
        label: t('cron.schedule.scope'),
        value: detail.scopes.includes('website') ? t('cron.schedule.scopeWebsite') : '',
      });
      break;
    case 'website':
      rows.push({ label: t('cron.schedule.site'), value: detail.website });
      rows.push({ label: t('cron.schedule.target'), value: target });
      rows.push({
        label: t('cron.schedule.retention'),
        value: String(detail.retainCopies),
      });
      break;
    case 'database':
      rows.push({
        label: t('cron.schedule.database'),
        value: `${detail.dbType} / ${detail.dbName}`,
      });
      rows.push({ label: t('cron.schedule.target'), value: target });
      rows.push({
        label: t('cron.schedule.retention'),
        value: String(detail.retainCopies),
      });
      break;
    case 'directory':
      rows.push({ label: t('cron.schedule.sourceDir'), value: detail.sourceDir, mono: true });
      rows.push({ label: t('cron.schedule.target'), value: target });
      rows.push({
        label: t('cron.schedule.retention'),
        value: String(detail.retainCopies),
      });
      break;
    case 'curl':
      rows.push({
        label: t('cron.schedule.url'),
        value:
          detail.urlItems.length > 1
            ? t('cron.schedule.urlCount', { count: detail.urlItems.length })
            : detail.url,
        mono: true,
      });
      rows.push({ label: t('cron.schedule.timeout'), value: String(detail.timeout) });
      rows.push({ label: t('cron.schedule.retry'), value: String(detail.retryTimes) });
      break;
    default:
      break;
  }
  return rows;
}

interface CronContentCardProps {
  detail: CronTaskDetail;
  targetName?: string;
  testID?: string;
}

/** Read-only task content used by the schedule editor. */
export function CronContentCard({ detail, targetName = '', testID }: CronContentCardProps) {
  const { t } = useTranslation();
  const tr = t as unknown as CronTranslate;
  const theme = useAppTheme();
  const rows = cronContentRows(detail, targetName, tr);

  return (
    <View style={{ gap: theme.spacing['3'] }}>
      <KeyValueCard rows={rows} testID={testID ?? 'schedule-content'} />
      {detail.type === 'shell' && detail.script.length > 0 ? (
        <Card testID="schedule-script">
          <Text
            style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
          >
            {t('cron.schedule.script')}
          </Text>
          <Text
            selectable
            style={{
              ...textStyle(theme, 'code'),
              color: theme.color['text.primary'],
              marginTop: theme.spacing['2'],
            }}
          >
            {detail.script}
          </Text>
        </Card>
      ) : null}
    </View>
  );
}
