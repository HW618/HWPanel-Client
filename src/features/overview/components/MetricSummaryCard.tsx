import { Text, View } from 'react-native';

import { useAppTheme } from '@/core/theme';
import { Card, textStyle } from '@/core/ui';

export interface MetricSummaryRow {
  label: string;
  value: string;
  /** Semantic color resolved by the caller from the theme. */
  color?: string;
}

export interface MetricSummaryCardProps {
  title: string;
  badge?: string;
  rows: readonly MetricSummaryRow[];
  footer?: string;
  onPress?: () => void;
  testID?: string;
}

/** Compact network / disk-I/O card (design 03 TwoColumnCardRow). */
export function MetricSummaryCard({
  title,
  badge,
  rows,
  footer,
  onPress,
  testID,
}: MetricSummaryCardProps) {
  const theme = useAppTheme();

  return (
    <Card onPress={onPress} style={{ flex: 1 }} testID={testID}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <Text
          numberOfLines={1}
          style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
        >
          {title}
        </Text>
        {badge != null ? (
          <Text
            numberOfLines={1}
            style={{
              ...textStyle(theme, 'badge'),
              color: theme.color['brand.onSoft'],
              flexShrink: 1,
              marginLeft: theme.spacing['2'],
            }}
          >
            {badge}
          </Text>
        ) : null}
      </View>
      <View style={{ gap: theme.spacing['2'], marginTop: theme.spacing['3'] }}>
        {rows.map((row) => (
          <View
            key={row.label}
            style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' }}
          >
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {row.label}
            </Text>
            <Text
              numberOfLines={1}
              style={{
                ...textStyle(theme, 'bodyMedium'),
                color: row.color ?? theme.color['text.primary'],
                fontVariant: ['tabular-nums'],
              }}
            >
              {row.value}
            </Text>
          </View>
        ))}
      </View>
      {footer != null ? (
        <Text
          numberOfLines={1}
          style={{
            ...textStyle(theme, 'caption'),
            color: theme.color['text.subtle'],
            marginTop: theme.spacing['3'],
          }}
        >
          {footer}
        </Text>
      ) : null}
    </Card>
  );
}
