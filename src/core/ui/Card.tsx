import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { shadowStyle } from './style';

export interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  padded?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Card({
  children,
  onPress,
  disabled = false,
  padded = true,
  accessibilityLabel,
  style,
  testID,
}: CardProps) {
  const theme = useAppTheme();
  const highlight = theme.elevation.card.topHighlightBorder;
  const base: ViewStyle = {
    backgroundColor: theme.color['bg.surface'],
    borderColor: theme.color['border.hairline'],
    borderRadius: theme.radius.lg,
    borderTopColor: highlight ?? theme.color['border.hairline'],
    borderWidth: theme.borderWidth.hairline,
    padding: padded ? theme.spacing.cardPadding : 0,
    ...shadowStyle(theme, 'card'),
  };

  if (!onPress) {
    return (
      <View accessibilityLabel={accessibilityLabel} style={[base, style]} testID={testID}>
        {children}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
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
      {children}
    </Pressable>
  );
}
