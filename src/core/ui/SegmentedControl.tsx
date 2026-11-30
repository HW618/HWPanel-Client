import { Pressable, Text, View } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { shadowStyle } from './style';

export interface SegmentedOption {
  value: string;
  label: string;
}

export interface SegmentedControlProps {
  options: readonly SegmentedOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  testID?: string;
}

export function SegmentedControl({
  options,
  value,
  onChange,
  disabled = false,
  testID,
}: SegmentedControlProps) {
  const theme = useAppTheme();

  return (
    <View
      style={{
        backgroundColor: theme.color['bg.segmentedTrack'],
        borderRadius: theme.radius.md,
        flexDirection: 'row',
        gap: theme.spacing['1'],
        padding: theme.spacing['1'],
      }}
      testID={testID}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            accessibilityLabel={option.label}
            accessibilityRole="button"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            key={option.value}
            onPress={() => {
              if (!selected) {
                onChange(option.value);
              }
            }}
            style={({ pressed }) => [
              {
                alignItems: 'center',
                backgroundColor: selected ? theme.color['bg.surface'] : 'transparent',
                borderRadius: theme.radius.sm,
                flex: 1,
                justifyContent: 'center',
                paddingVertical: theme.spacing['2'],
                transform: [{ scale: pressed && !disabled ? theme.motion.pressScale : 1 }],
              },
              selected ? shadowStyle(theme, 'card') : null,
            ]}
            testID={testID ? `${testID}-${option.value}` : undefined}
          >
            <Text
              style={{
                color: selected ? theme.color['text.primary'] : theme.color['text.muted'],
                fontFamily: theme.typography.bodyMedium.fontFamily,
                fontSize: theme.typography.bodyMedium.fontSize,
                fontWeight: theme.typography.bodyMedium.fontWeight,
                lineHeight: theme.typography.bodyMedium.lineHeight,
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
