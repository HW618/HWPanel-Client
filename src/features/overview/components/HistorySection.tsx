import { Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Card, Skeleton, textStyle } from '@/core/ui';
import type { HistoryRange, HistorySeries } from '../api/history';

import { PillTabs, type PillTabOption } from './PillTabs';
import { TrendChart } from './TrendChart';

export type HistoryStatus = 'loading' | 'disabled' | 'ready';

export interface HistorySectionProps {
  range: HistoryRange;
  onChangeRange: (range: HistoryRange) => void;
  status: HistoryStatus;
  series?: HistorySeries;
  width: number;
  color?: string;
  testID?: string;
}

const RANGES: readonly HistoryRange[] = ['1h', '6h', '24h'];
const RANGE_LABEL_KEY = {
  '1h': 'metrics.trend.ranges.1h',
  '6h': 'metrics.trend.ranges.6h',
  '24h': 'metrics.trend.ranges.24h',
} as const;

/** History trend card with the two empty states from design 04. */
export function HistorySection({
  range,
  onChangeRange,
  status,
  series,
  width,
  color,
  testID,
}: HistorySectionProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  const options: PillTabOption[] = RANGES.map((value) => ({
    label: t(RANGE_LABEL_KEY[value]),
    value,
  }));
  const points = series?.points ?? [];

  return (
    <Card testID={testID}>
      <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
        {t('metrics.trend.title')}
      </Text>

      <View style={{ marginTop: theme.spacing['3'] }}>
        <PillTabs
          onChange={(value) => onChangeRange(value as HistoryRange)}
          options={options}
          value={range}
        />
      </View>

      <View style={{ marginTop: theme.spacing['3'] }}>
        {status === 'loading' ? (
          <View style={{ gap: theme.spacing['2'] }}>
            <Skeleton height={theme.spacing['8']} />
            <Skeleton height={theme.spacing['8']} />
          </View>
        ) : null}

        {status === 'disabled' ? (
          <EmptyHint
            body={t('metrics.history.disabledBody')}
            title={t('metrics.history.disabledTitle')}
          />
        ) : null}

        {status === 'ready' && points.length === 0 ? (
          <EmptyHint
            body={t('metrics.history.emptyBody')}
            title={t('metrics.history.emptyTitle')}
          />
        ) : null}

        {status === 'ready' && points.length > 0 ? (
          <TrendChart
            color={color ?? theme.color['chart.cpu']}
            height={160}
            points={points}
            testID="trend-chart"
            unit={series?.unit ?? 'percent'}
            width={width}
          />
        ) : null}
      </View>
    </Card>
  );
}

function EmptyHint({ title, body }: { title: string; body: string }) {
  const theme = useAppTheme();

  return (
    <View
      style={{
        backgroundColor: theme.color['bg.surfaceSoft'],
        borderRadius: theme.radius.md,
        padding: theme.spacing.cardPadding,
      }}
    >
      <Text style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'] }}>
        {title}
      </Text>
      <Text
        style={{
          ...textStyle(theme, 'caption'),
          color: theme.color['text.muted'],
          marginTop: theme.spacing['1'],
        }}
      >
        {body}
      </Text>
    </View>
  );
}
