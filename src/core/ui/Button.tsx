import { ActivityIndicator, Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';

import { layoutConfig, useAppTheme, type Theme } from '@/core/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'warning' | 'ghost';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface VariantColors {
  background: string;
  pressedBackground: string;
  text: string;
}

function variantColors(theme: Theme, variant: ButtonVariant): VariantColors {
  switch (variant) {
    case 'secondary':
      return {
        background: theme.color['bg.surfaceSoft'],
        pressedBackground: theme.color['bg.surfaceMuted'],
        text: theme.color['text.primary'],
      };
    case 'danger':
      return {
        background: theme.color['status.danger'],
        pressedBackground: theme.color['status.danger'],
        text: theme.color['text.onBrand'],
      };
    case 'warning':
      return {
        background: theme.color['status.warning'],
        pressedBackground: theme.color['status.warning'],
        text: theme.color['text.onBrand'],
      };
    case 'ghost':
      return {
        background: 'transparent',
        pressedBackground: theme.color['brand.soft'],
        text: theme.color['brand.primary'],
      };
    case 'primary':
    default:
      return {
        background: theme.color['brand.primary'],
        pressedBackground: theme.color['brand.pressed'],
        text: theme.color['text.onBrand'],
      };
  }
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  fullWidth = false,
  style,
  testID,
}: ButtonProps) {
  const theme = useAppTheme();
  const colors = variantColors(theme, variant);
  const blocked = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: blocked }}
      disabled={blocked}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        {
          alignItems: 'center',
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
          backgroundColor: pressed && !blocked ? colors.pressedBackground : colors.background,
          borderRadius: theme.radius.md,
          justifyContent: 'center',
          minHeight: layoutConfig.touchTargetMin,
          opacity: disabled && !loading ? theme.opacity : 1,
          paddingHorizontal: theme.spacing.cardPadding,
          paddingVertical: theme.spacing['2'],
          transform: [{ scale: pressed && !blocked ? theme.motion.pressScale : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.text} testID={testID ? `${testID}-loading` : undefined} />
      ) : (
        <Text
          numberOfLines={1}
          style={{
            color: colors.text,
            fontFamily: theme.typography.bodyMedium.fontFamily,
            fontSize: theme.typography.bodyMedium.fontSize,
            fontWeight: theme.typography.bodyMedium.fontWeight,
            lineHeight: theme.typography.bodyMedium.lineHeight,
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}
