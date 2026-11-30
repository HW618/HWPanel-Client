import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/core/theme';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Chip({
  label,
  selected = false,
  onPress,
  disabled = false,
  style,
  testID,
}: ChipProps) {
  const theme = useAppTheme();
  const state = { selected, disabled };
  const base: ViewStyle = {
    alignSelf: 'flex-start',
    backgroundColor: selected ? theme.color['brand.primary'] : theme.color['bg.surface'],
    borderColor: selected ? theme.color['brand.primary'] : theme.color['border.control'],
    borderRadius: theme.radius.pill,
    borderWidth: theme.borderWidth.hairline,
    paddingHorizontal: theme.spacing.cardPadding,
    paddingVertical: theme.spacing['2'],
  };
  const textStyle = {
    color: selected ? theme.color['text.onBrand'] : theme.color['text.muted'],
    fontFamily: theme.typography.bodyMedium.fontFamily,
    fontSize: theme.typography.bodyMedium.fontSize,
    fontWeight: theme.typography.bodyMedium.fontWeight,
    lineHeight: theme.typography.bodyMedium.lineHeight,
  };

  if (!onPress) {
    return (
      <View
        accessibilityState={state}
        style={[base, disabled && { opacity: theme.opacity }, style]}
        testID={testID}
      >
        <Text style={textStyle}>{label}</Text>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={state}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        base,
        disabled && { opacity: theme.opacity },
        pressed && !disabled && { transform: [{ scale: theme.motion.pressScale }] },
        style,
      ]}
    >
      <Text style={textStyle}>{label}</Text>
    </Pressable>
  );
}
