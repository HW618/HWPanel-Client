import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { formatPercent, formatRate } from '@/core/format';
import { useAppTheme } from '@/core/theme';
import { textStyle } from '@/core/ui';

import type { HistoryPoint } from '../api/history';
import { chartGeometry, indexAtX } from '../chart';

export interface TrendChartProps {
  points: readonly HistoryPoint[];
  unit: 'percent' | 'B/s';
  color: string;
  width: number;
  height: number;
  testID?: string;
}

const PADDING = 14;

/** Area/line chart with a touch-driven tooltip (design 04). */
export function TrendChart({ points, unit, color, width, height, testID }: TrendChartProps) {
  const theme = useAppTheme();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const geometry = chartGeometry(points, { height, padding: PADDING, width });
  const active = activeIndex == null ? null : geometry.coords[activeIndex];

  return (
    <View style={{ height, width }} testID={testID}>
      <Svg height={height} width={width}>
        {[0.25, 0.5, 0.75].map((fraction) => (
          <Line
            key={fraction}
            stroke={theme.color['chart.grid']}
            strokeWidth={theme.borderWidth.hairline}
            x1={PADDING}
            x2={width - PADDING}
            y1={PADDING + fraction * (height - PADDING * 2)}
            y2={PADDING + fraction * (height - PADDING * 2)}
          />
        ))}
        {geometry.linePath.length > 0 ? (
          <>
            <Path d={geometry.areaPath} fill={color} fillOpacity={0.14} stroke="none" />
            <Path
              d={geometry.linePath}
              fill="none"
              stroke={color}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={theme.borderWidth.focus}
            />
          </>
        ) : null}
        {active != null ? (
          <>
            <Line
              stroke={theme.color['chart.axis']}
              strokeDasharray="3 3"
              strokeWidth={theme.borderWidth.hairline}
              x1={active.x}
              x2={active.x}
              y1={PADDING}
              y2={height - PADDING}
            />
            <Circle cx={active.x} cy={active.y} fill={color} r={theme.spacing['1'] + 1} />
          </>
        ) : null}
      </Svg>

      {points.length > 0 ? (
        <View
          onResponderGrant={(event) =>
            setActiveIndex(indexAtX(event.nativeEvent.locationX, width, points.length))
          }
          onResponderMove={(event) =>
            setActiveIndex(indexAtX(event.nativeEvent.locationX, width, points.length))
          }
          onResponderRelease={() => setActiveIndex(null)}
          onStartShouldSetResponder={() => true}
          style={{ bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 }}
          testID="trend-touch"
        />
      ) : null}

      {activeIndex != null ? (
        <View
          pointerEvents="none"
          style={{
            backgroundColor: theme.color['bg.surface'],
            borderColor: theme.color['border.hairline'],
            borderRadius: theme.radius.sm,
            borderWidth: theme.borderWidth.hairline,
            paddingHorizontal: theme.spacing['2'],
            paddingVertical: theme.spacing['1'],
            position: 'absolute',
            right: theme.spacing['1'],
            top: theme.spacing['1'],
          }}
        >
          <Text
            style={{
              ...textStyle(theme, 'bodyMedium'),
              color: theme.color['text.primary'],
              fontVariant: ['tabular-nums'],
            }}
          >
            {formatValue(points[activeIndex]?.value ?? 0, unit)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function formatValue(value: number, unit: 'percent' | 'B/s'): string {
  return unit === 'percent' ? formatPercent(value) : formatRate(value);
}
