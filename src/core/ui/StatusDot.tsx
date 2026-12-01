import { View } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { toneColors, type Tone } from './tone';

export interface StatusDotProps {
  tone: Tone;
  size?: number;
  glow?: boolean;
  testID?: string;
}

export function StatusDot({ tone, size, glow = false, testID }: StatusDotProps) {
  const theme = useAppTheme();
  const colors = toneColors(theme, tone);
  const dotSize = size ?? theme.spacing['2'];
  const glowSize = dotSize + theme.spacing['1'];

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }} testID={testID}>
      {glow ? (
        <View
          style={{
            backgroundColor: colors.foreground,
            borderRadius: theme.radius.pill,
            height: glowSize,
            opacity: 0.2,
            position: 'absolute',
            width: glowSize,
          }}
        />
      ) : null}
      <View
        style={{
          backgroundColor: colors.foreground,
          borderRadius: theme.radius.pill,
          height: dotSize,
          width: dotSize,
        }}
      />
    </View>
  );
}
