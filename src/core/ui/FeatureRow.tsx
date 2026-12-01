import type { ReactNode } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/core/theme';

import type { FeatureBadge } from './FeatureTile';
import { StatusChip } from './StatusChip';
import { textStyle } from './style';

export interface FeatureRowProps {
  title: string;
  description?: string;
  icon: ReactNode;
  badge?: FeatureBadge;
  disabled?: boolean;
  showChevron?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * One row in the "all features" directory. No store access and no routing:
 * screens pass the data and the press handler.
 */
export function FeatureRow({
  title,
  description,
  icon,
  badge,
  disabled = false,
  showChevron = true,
  onPress,
  style,
  testID,
}: FeatureRowProps) {
  const theme = useAppTheme();

  return (
    <Pressable
      accessibilityLabel={title}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled || !onPress}
      onPress={onPress}
      style={({ pressed }) => [
        {
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing['3'],
          minHeight: theme.spacing['8'],
          opacity: disabled ? theme.opacity : 1,
          paddingVertical: theme.spacing['3'],
          transform: [{ scale: pressed && !disabled ? theme.motion.pressScale : 1 }],
        },
        style,
      ]}
      testID={testID}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: theme.color['bg.surfaceSoft'],
          borderRadius: theme.radius.sm,
          height: theme.spacing['8'],
          justifyContent: 'center',
          width: theme.spacing['8'],
        }}
      >
        {icon}
      </View>
      <View style={{ flex: 1, gap: theme.spacing['1'] }}>
        <View
          style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}
        >
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'] }}
          >
            {title}
          </Text>
          {badge ? <StatusChip label={badge.label} tone={badge.tone} /> : null}
        </View>
        {description ? (
          <Text
            numberOfLines={2}
            style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
          >
            {description}
          </Text>
        ) : null}
      </View>
      {showChevron && onPress ? (
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ ...textStyle(theme, 'body'), color: theme.color['text.muted'] }}
        >
          ›
        </Text>
      ) : null}
    </Pressable>
  );
}
