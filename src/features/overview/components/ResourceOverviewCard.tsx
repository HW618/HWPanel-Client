import { Pressable, Text, View } from 'react-native';

import { formatBytes, formatBytesParts, formatLoad } from '@/core/format';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Card, RingGauge, textStyle } from '@/core/ui';

import { remainingResource } from '../resources';

export type ResourceDimension = 'cpu' | 'memory' | 'disk';

export interface ResourceOverviewCardProps {
  cpuPercent: number;
  memory: { used: number; total: number; percent: number; available?: number };
  disk: { used: number; total: number; percent: number };
  swap: { used: number; total: number; percent: number };
  load: { l1: number; l5: number; l15: number };
  /** Ring tap opens the matching drill-down tab (AC-03.2). */
  onPressDimension?: (dimension: ResourceDimension) => void;
  testID?: string;
}

export function ResourceOverviewCard({
  cpuPercent,
  memory,
  disk,
  swap,
  load,
  onPressDimension,
  testID,
}: ResourceOverviewCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const remainingCpu = Math.max(0, 100 - cpuPercent);
  const memoryRemaining = remainingResource(
    memory.total,
    memory.used,
    memory.percent,
    memory.available,
  );
  const diskRemaining = remainingResource(disk.total, disk.used, disk.percent);
  const memoryParts = formatBytesParts(memoryRemaining.availableBytes);
  const diskParts = formatBytesParts(diskRemaining.availableBytes);

  return (
    <Card testID={testID}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
        <Text
          style={{
            ...textStyle(theme, 'cardTitle'),
            color: theme.color['text.primary'],
            flex: 1,
          }}
        >
          {t('overview.core.title')}
        </Text>
        <Text
          numberOfLines={1}
          style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
        >
          {t('overview.core.remainingHint')}
        </Text>
      </View>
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
            detail={t('overview.core.available')}
            dimension="cpu"
            label={t('overview.dimensions.cpu')}
            percent={remainingCpu}
            testID="ring-cpu"
            tonePercent={cpuPercent}
            unit="%"
            value={String(Math.round(remainingCpu))}
          />
        </Pressable>
        <Pressable
          accessibilityLabel={t('overview.dimensions.memory')}
          accessibilityRole="button"
          onPress={() => onPressDimension?.('memory')}
        >
          <RingGauge
            detail={t('overview.core.available')}
            dimension="memory"
            label={t('overview.dimensions.memory')}
            percent={memoryRemaining.availablePercent}
            testID="ring-memory"
            tonePercent={memory.percent}
            unit={memoryParts.unit}
            value={memoryParts.value}
          />
        </Pressable>
        <Pressable
          accessibilityLabel={t('overview.dimensions.disk')}
          accessibilityRole="button"
          onPress={() => onPressDimension?.('disk')}
        >
          <RingGauge
            detail={t('overview.core.available')}
            dimension="disk"
            label={t('overview.dimensions.disk')}
            percent={diskRemaining.availablePercent}
            testID="ring-disk"
            tonePercent={disk.percent}
            unit={diskParts.unit}
            value={diskParts.value}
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
