import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

import { layoutConfig, useAppTheme } from '@/core/theme';

export interface IconButtonProps {
  icon: ReactNode;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
  glass?: boolean;
  testID?: string;
}

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  disabled = false,
  glass = false,
  testID,
}: IconButtonProps) {
  const theme = useAppTheme();

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          alignItems: 'center',
          backgroundColor: glass ? theme.color['bg.pillGlass'] : 'transparent',
          borderRadius: theme.radius.pill,
          height: layoutConfig.touchTargetMin,
          justifyContent: 'center',
          opacity: disabled ? theme.opacity : 1,
          transform: [{ scale: pressed && !disabled ? theme.motion.pressScale : 1 }],
          width: layoutConfig.touchTargetMin,
        },
      ]}
      testID={testID}
    >
      {icon}
    </Pressable>
  );
}
