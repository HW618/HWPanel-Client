import { Text, View } from 'react-native';

import { formatBytes, formatRate } from '@/core/format';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Card, Chip, textStyle } from '@/core/ui';

export interface NetworkDetailCardProps {
  /** Options from `/hosts/monitor/netoptions` (`all`, `eth0`, `lo`, …). */
  interfaces: readonly string[];
  selected: string;
  onSelect: (name: string) => void;
  rates: { up: number; down: number };
  totals: { sent: number; recv: number };
  testID?: string;
}

/** Network drill-down: interface picker plus live rates and totals. */
export function NetworkDetailCard({
  interfaces,
  selected,
  onSelect,
  rates,
  totals,
  testID,
}: NetworkDetailCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  return (
    <Card testID={testID}>
      <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
        {t('metrics.tabs.network')}
      </Text>

      <Text
        style={{
          ...textStyle(theme, 'caption'),
          color: theme.color['text.muted'],
          marginTop: theme.spacing['2'],
        }}
      >
        {t('metrics.network.interface')}
      </Text>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: theme.spacing['2'],
          marginTop: theme.spacing['2'],
        }}
      >
        {interfaces.map((name) => (
          <Chip
            key={name}
            label={name}
            onPress={() => onSelect(name)}
            selected={name === selected}
          />
        ))}
      </View>

      <Text
        style={{
          ...textStyle(theme, 'caption'),
          color: theme.color['text.muted'],
          marginTop: theme.spacing['4'],
        }}
      >
        {t('metrics.network.live')}
      </Text>
      <View
        style={{ flexDirection: 'row', gap: theme.spacing['4'], marginTop: theme.spacing['2'] }}
      >
        <Stat
          color={theme.color['chart.netUp']}
          label={t('metrics.network.up')}
          value={formatRate(rates.up)}
        />
        <Stat
          color={theme.color['chart.netDown']}
          label={t('metrics.network.down')}
          value={formatRate(rates.down)}
        />
      </View>

      <View
        style={{
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          flexDirection: 'row',
          gap: theme.spacing['4'],
          marginTop: theme.spacing['3'],
          paddingTop: theme.spacing['3'],
        }}
      >
        <Stat label={t('metrics.network.totalSent')} value={formatBytes(totals.sent)} />
        <Stat label={t('metrics.network.totalRecv')} value={formatBytes(totals.recv)} />
      </View>
    </Card>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const theme = useAppTheme();

  return (
    <View style={{ flex: 1 }}>
      <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
        {label}
      </Text>
      <Text
        style={{
          ...textStyle(theme, 'bodyMedium'),
          color: color ?? theme.color['text.primary'],
          fontVariant: ['tabular-nums'],
          marginTop: theme.spacing['1'],
        }}
      >
        {value}
      </Text>
    </View>
  );
}
