import { useEffect, useRef } from 'react';
import { Animated, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/core/theme';

export interface SkeletonProps {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Skeleton({ width = '100%', height, radius, style, testID }: SkeletonProps) {
  const theme = useAppTheme();
  const opacity = useRef(new Animated.Value(0.2)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          duration: theme.motion.duration.gauge,
          toValue: 0.7,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          duration: theme.motion.duration.gauge,
          toValue: 0.2,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, theme.motion.duration.gauge]);

  return (
    <View
      style={[
        {
          backgroundColor: theme.color['skeleton.base'],
          borderRadius: radius ?? theme.radius.sm,
          height: height ?? theme.spacing['4'],
          overflow: 'hidden',
          width,
        },
        style,
      ]}
      testID={testID}
    >
      <Animated.View
        style={{
          ...({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as ViewStyle),
          backgroundColor: theme.color['skeleton.shimmer'],
          opacity,
        }}
      />
    </View>
  );
}
