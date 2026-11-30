import { Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { layoutConfig, useAppTheme } from '@/core/theme';

import { textStyle } from './style';
import { gaugeColor, type GaugeDimension } from './tone';

export interface RingGaugeProps {
  percent: number;
  dimension: GaugeDimension;
  label: string;
  detail?: string;
  size?: number;
  testID?: string;
}

export function RingGauge({ percent, dimension, label, detail, size, testID }: RingGaugeProps) {
  const theme = useAppTheme();
  const diameter = size ?? layoutConfig.ringGaugeSize;
  const strokeWidth = layoutConfig.ringStrokeWidth;
  const radius = (diameter - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const color = gaugeColor(theme, dimension, clamped);
  const center = diameter / 2;

  return (
    <View
      style={{
        alignItems: 'center',
        height: diameter,
        justifyContent: 'center',
        width: diameter,
      }}
      testID={testID}
    >
      <Svg height={diameter} style={{ position: 'absolute' }} width={diameter}>
        <G transform={`rotate(-90 ${center} ${center})`}>
          <Circle
            cx={center}
            cy={center}
            fill="none"
            r={radius}
            stroke={theme.color['chart.track']}
            strokeWidth={strokeWidth}
          />
          <Circle
            cx={center}
            cy={center}
            fill="none"
            r={radius}
            stroke={color}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - clamped / 100)}
            strokeLinecap="round"
            strokeWidth={strokeWidth}
            testID={testID ? `${testID}-progress` : undefined}
          />
        </G>
      </Svg>
      <Text style={{ ...textStyle(theme, 'metricLarge'), color: theme.color['text.primary'] }}>
        {Math.round(clamped)}%
      </Text>
      <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
        {label}
      </Text>
      {detail ? (
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}
