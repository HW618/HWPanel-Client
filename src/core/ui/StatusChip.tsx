import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { toneColors, type Tone } from './tone';

export interface StatusChipProps {
  label: string;
  tone: Tone;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function StatusChip({ label, tone, style, testID }: StatusChipProps) {
  const theme = useAppTheme();
  const colors = toneColors(theme, tone);

  return (
    <View
      style={[
        {
          alignSelf: 'flex-start',
          backgroundColor: colors.background,
          borderRadius: theme.radius.xs,
          paddingHorizontal: theme.spacing['2'],
          paddingVertical: theme.spacing['1'],
        },
        style,
      ]}
      testID={testID}
    >
      <Text
        style={{
          color: colors.text,
          fontFamily: theme.typography.badge.fontFamily,
          fontSize: theme.typography.badge.fontSize,
          fontWeight: theme.typography.badge.fontWeight,
          lineHeight: theme.typography.badge.lineHeight,
        }}
      >
        {label}
      </Text>
    </View>
  );
}
