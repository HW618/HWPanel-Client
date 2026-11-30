import { View } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { gaugeColor, type GaugeDimension } from './tone';

export interface MiniProgressBarProps {
  percent: number;
  dimension?: GaugeDimension;
  color?: string;
  height?: number;
  testID?: string;
}

export function MiniProgressBar({
  percent,
  dimension = 'cpu',
  color,
  height,
  testID,
}: MiniProgressBarProps) {
  const theme = useAppTheme();
  const clamped = Math.max(0, Math.min(100, percent));
  const barHeight = height ?? theme.spacing['1'];
  const fillColor = color ?? gaugeColor(theme, dimension, clamped);

  return (
    <View
      style={{
        backgroundColor: theme.color['chart.track'],
        borderRadius: theme.radius.pill,
        height: barHeight,
        overflow: 'hidden',
        width: '100%',
      }}
      testID={testID}
    >
      <View
        style={{
          backgroundColor: fillColor,
          borderRadius: theme.radius.pill,
          height: barHeight,
          width: `${clamped}%` as `${number}%`,
        }}
        testID={testID ? `${testID}-fill` : undefined}
      />
    </View>
  );
}
