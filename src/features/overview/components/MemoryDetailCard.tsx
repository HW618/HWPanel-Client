import { Text, View } from 'react-native';

import { formatBytes, formatPercent } from '@/core/format';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Card, textStyle } from '@/core/ui';

export interface MemoryDetailCardProps {
  memory: {
    total: number;
    used: number;
    percent: number;
    available: number;
    cache: number;
    shard: number;
  };
  swap: { total: number; used: number; percent: number };
  testID?: string;
}

/** Memory drill-down: totals, buffers/cache and swap (contracts/api/monitor.md §2). */
export function MemoryDetailCard({ memory, swap, testID }: MemoryDetailCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  const rows = [
    { label: t('metrics.memory.total'), value: formatBytes(memory.total) },
    {
      label: t('metrics.memory.used'),
      value: `${formatBytes(memory.used)} · ${formatPercent(memory.percent)}`,
    },
    { label: t('metrics.memory.available'), value: formatBytes(memory.available) },
    { label: t('metrics.memory.cache'), value: formatBytes(memory.cache) },
    { label: t('metrics.memory.shard'), value: formatBytes(memory.shard) },
  ];

  return (
    <Card testID={testID}>
      <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
        {t('metrics.tabs.memory')}
      </Text>
      <Text
        style={{
          ...textStyle(theme, 'caption'),
          color: theme.color['text.muted'],
          marginTop: theme.spacing['2'],
        }}
      >
        {t('metrics.memory.breakdown')}
      </Text>

      <View style={{ marginTop: theme.spacing['2'] }}>
        {rows.map((row) => (
          <DetailRow key={row.label} label={row.label} value={row.value} />
        ))}
      </View>

      <View
        style={{
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          marginTop: theme.spacing['2'],
          paddingTop: theme.spacing['2'],
        }}
      >
        <DetailRow
          label={t('metrics.memory.swap')}
          value={`${formatBytes(swap.used)} / ${formatBytes(swap.total)}`}
        />
      </View>
    </Card>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const theme = useAppTheme();

  return (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: theme.spacing['1'],
      }}
    >
      <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
        {label}
      </Text>
      <Text
        style={{
          ...textStyle(theme, 'bodyMedium'),
          color: theme.color['text.primary'],
          fontVariant: ['tabular-nums'],
        }}
      >
        {value}
      </Text>
    </View>
  );
}
