import { Pressable, Text, View } from 'react-native';

import { formatBytes, formatLoad } from '@/core/format';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Card, RingGauge, textStyle } from '@/core/ui';

export type ResourceDimension = 'cpu' | 'memory' | 'disk';

export interface ResourceOverviewCardProps {
  cpuPercent: number;
  cpuCores: number;
  memory: { used: number; total: number; percent: number };
  disk: { used: number; total: number; percent: number };
  swap: { used: number; total: number; percent: number };
  load: { l1: number; l5: number; l15: number };
  /** Ring tap opens the matching drill-down tab (AC-03.2). */
  onPressDimension?: (dimension: ResourceDimension) => void;
  testID?: string;
}

export function ResourceOverviewCard({
  cpuPercent,
  cpuCores,
  memory,
  disk,
  swap,
  load,
  onPressDimension,
  testID,
}: ResourceOverviewCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  return (
    <Card testID={testID}>
      <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
        {t('overview.core.title')}
      </Text>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginTop: theme.spacing['4'],
        }}
      >
        <Pressable
          accessibilityLabel={t('overview.dimensions.cpu')}
          accessibilityRole="button"
          onPress={() => onPressDimension?.('cpu')}
        >
          <RingGauge
            detail={t('overview.core.cores', { count: cpuCores })}
            dimension="cpu"
            label={t('overview.dimensions.cpu')}
            percent={cpuPercent}
            testID="ring-cpu"
          />
        </Pressable>
        <Pressable
          accessibilityLabel={t('overview.dimensions.memory')}
          accessibilityRole="button"
          onPress={() => onPressDimension?.('memory')}
        >
          <RingGauge
            detail={`${formatBytes(memory.used)} / ${formatBytes(memory.total)}`}
            dimension="memory"
            label={t('overview.dimensions.memory')}
            percent={memory.percent}
            testID="ring-memory"
          />
        </Pressable>
        <Pressable
          accessibilityLabel={t('overview.dimensions.disk')}
          accessibilityRole="button"
          onPress={() => onPressDimension?.('disk')}
        >
          <RingGauge
            detail={`${formatBytes(disk.used)} / ${formatBytes(disk.total)}`}
            dimension="disk"
            label={t('overview.dimensions.disk')}
            percent={disk.percent}
            testID="ring-disk"
          />
        </Pressable>
      </View>
      <View
        style={{
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          flexDirection: 'row',
          gap: theme.spacing['3'],
          marginTop: theme.spacing['4'],
          paddingTop: theme.spacing['3'],
        }}
      >
        <MiniMetric
          label={t('overview.core.load')}
          value={formatLoad(load.l1, load.l5, load.l15)}
        />
        <MiniMetric
          label={t('overview.core.swap')}
          value={`${formatBytes(swap.used)} / ${formatBytes(swap.total)}`}
        />
      </View>
    </Card>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  const theme = useAppTheme();

  return (
    <View style={{ flex: 1, gap: theme.spacing['1'] }}>
      <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
        {label}
      </Text>
      <Text
        numberOfLines={1}
        style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'] }}
      >
        {value}
      </Text>
    </View>
  );
}
