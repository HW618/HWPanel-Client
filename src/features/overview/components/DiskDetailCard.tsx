import { Text, View } from 'react-native';

import { formatBytes, formatPercent, formatRate } from '@/core/format';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Card, textStyle } from '@/core/ui';

import type { DiskRow } from '../api/types';

export interface DiskDetailCardProps {
  disks: readonly DiskRow[];
  rates: { read: number; write: number };
  testID?: string;
}

/** Disk drill-down: live I/O and every mount from `diskData` (no `/df` call). */
export function DiskDetailCard({ disks, rates, testID }: DiskDetailCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  return (
    <Card testID={testID}>
      <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
        {t('metrics.tabs.disk')}
      </Text>

      <View
        style={{
          flexDirection: 'row',
          gap: theme.spacing['4'],
          marginTop: theme.spacing['3'],
        }}
      >
        <Rate label={t('metrics.disk.read')} value={formatRate(rates.read)} />
        <Rate label={t('metrics.disk.write')} value={formatRate(rates.write)} />
      </View>

      <Text
        style={{
          ...textStyle(theme, 'caption'),
          color: theme.color['text.muted'],
          marginTop: theme.spacing['4'],
        }}
      >
        {t('metrics.disk.mounts')}
      </Text>

      <View style={{ marginTop: theme.spacing['2'] }}>
        {disks.map((disk) => (
          <View
            key={`${disk.path}-${disk.device ?? ''}`}
            style={{
              borderTopColor: theme.color['border.hairline'],
              borderTopWidth: theme.borderWidth.hairline,
              paddingVertical: theme.spacing['2'],
            }}
          >
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'space-between',
              }}
            >
              <Text
                numberOfLines={1}
                style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'] }}
              >
                {disk.path}
              </Text>
              <Text
                style={{
                  ...textStyle(theme, 'bodyMedium'),
                  color: theme.color['text.primary'],
                  fontVariant: ['tabular-nums'],
                }}
              >
                {formatPercent(disk.percent)}
              </Text>
            </View>
            <Text
              numberOfLines={1}
              style={{
                ...textStyle(theme, 'caption'),
                color: theme.color['text.subtle'],
                marginTop: theme.spacing['1'],
              }}
            >
              {disk.device ?? ''}
            </Text>
            <Text
              style={{
                ...textStyle(theme, 'caption'),
                color: theme.color['text.muted'],
                fontVariant: ['tabular-nums'],
                marginTop: theme.spacing['1'],
              }}
            >
              {t('metrics.disk.usage', {
                total: formatBytes(disk.total),
                used: formatBytes(disk.used),
              })}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function Rate({ label, value }: { label: string; value: string }) {
  const theme = useAppTheme();

  return (
    <View style={{ flex: 1 }}>
      <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
        {label}
      </Text>
      <Text
        style={{
          ...textStyle(theme, 'bodyMedium'),
          color: theme.color['text.primary'],
          fontVariant: ['tabular-nums'],
          marginTop: theme.spacing['1'],
        }}
      >
        {value}
      </Text>
    </View>
  );
}
