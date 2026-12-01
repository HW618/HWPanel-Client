import type { ReactNode } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { StatusChip } from './StatusChip';
import { textStyle } from './style';
import type { Tone } from './tone';

export interface FeatureBadge {
  label: string;
  tone: Tone;
}

export interface FeatureTileProps {
  label: string;
  icon: ReactNode;
  badge?: FeatureBadge;
  disabled?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Compact quick-entry tile. Presentation only — the caller owns routing. */
export function FeatureTile({
  label,
  icon,
  badge,
  disabled = false,
  onPress,
  style,
  testID,
}: FeatureTileProps) {
  const theme = useAppTheme();

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled || !onPress}
      onPress={onPress}
      style={({ pressed }) => [
        {
          alignItems: 'center',
          backgroundColor: theme.color['bg.surfaceSoft'],
          borderRadius: theme.radius.sm,
          gap: theme.spacing['2'],
          justifyContent: 'center',
          minHeight: theme.spacing['8'] + theme.spacing['8'],
          opacity: disabled ? theme.opacity : 1,
          paddingHorizontal: theme.spacing['1'],
          paddingVertical: theme.spacing['2'],
          transform: [{ scale: pressed && !disabled ? theme.motion.pressScale : 1 }],
        },
        style,
      ]}
      testID={testID}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: badge?.tone === 'warning'
            ? theme.color['status.warningBg']
            : theme.color['brand.soft'],
          borderRadius: theme.radius.sm,
          height: theme.spacing['8'],
          justifyContent: 'center',
          width: theme.spacing['8'],
        }}
      >
        {icon}
      </View>
      <Text
        numberOfLines={1}
        style={{
          ...textStyle(theme, 'badge'),
          color: theme.color['text.secondary'],
          textAlign: 'center',
        }}
      >
        {label}
      </Text>
      {badge ? <StatusChip label={badge.label} tone={badge.tone} /> : null}
    </Pressable>
  );
}
