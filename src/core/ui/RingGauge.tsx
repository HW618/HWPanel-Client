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
  /** Optional display value split from its unit (remaining capacity, ...). */
  value?: string;
  unit?: string;
  /** Threshold colour is based on this value when display value is inverted. */
  tonePercent?: number;
  size?: number;
  testID?: string;
}

export function RingGauge({
  percent,
  dimension,
  label,
  detail,
  value,
  unit,
  tonePercent,
  size,
  testID,
}: RingGaugeProps) {
  const theme = useAppTheme();
  const diameter = size ?? layoutConfig.ringGaugeSize;
  const strokeWidth = layoutConfig.ringStrokeWidth;
  const radius = (diameter - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const color = gaugeColor(theme, dimension, tonePercent ?? clamped);
  const center = diameter / 2;
  const metricStyle = {
    ...textStyle(theme, 'metricLarge'),
    color: theme.color['text.primary'],
    maxWidth: diameter - theme.spacing['4'],
    textAlign: 'center' as const,
  };

  return (
    <View style={{ alignItems: 'center', gap: theme.spacing['2'] }} testID={testID}>
      <View
        style={{
          alignItems: 'center',
          height: diameter,
          justifyContent: 'center',
          width: diameter,
        }}
        testID={testID ? `${testID}-ring` : undefined}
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
        {value == null && unit == null ? (
          <Text style={metricStyle}>{Math.round(clamped)}%</Text>
        ) : (
          <Text
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            numberOfLines={1}
            style={metricStyle}
            testID={testID ? `${testID}-value` : undefined}
          >
            {value ?? String(Math.round(clamped))}
            {unit != null ? (
              <Text
                style={{
                  ...textStyle(theme, 'caption'),
                  color: theme.color['text.muted'],
                  fontVariant: ['tabular-nums'],
                }}
              >
                {unit}
              </Text>
            ) : null}
          </Text>
        )}
        {detail ? (
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
            {detail}
          </Text>
        ) : null}
      </View>
      <Text style={{ ...textStyle(theme, 'metricLabel'), color: theme.color['text.primary'] }}>
        {label}
      </Text>
    </View>
  );
}
