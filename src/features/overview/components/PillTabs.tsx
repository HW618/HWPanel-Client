import { Pressable, Text, View } from 'react-native';

import { useAppTheme } from '@/core/theme';
import { textStyle } from '@/core/ui';

export interface PillTabOption {
  value: string;
  label: string;
}

export interface PillTabsProps {
  options: readonly PillTabOption[];
  value: string;
  onChange: (value: string) => void;
  testID?: string;
}

/** Horizontal pill tabs for the five metric dimensions (design 04). */
export function PillTabs({ options, value, onChange, testID }: PillTabsProps) {
  const theme = useAppTheme();

  return (
    <View
      style={{
        backgroundColor: theme.color['bg.segmentedTrack'],
        borderRadius: theme.radius.pill,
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
            accessibilityRole="button"
            accessibilityState={{ selected }}
            key={option.value}
            onPress={() => {
              if (!selected) {
                onChange(option.value);
              }
            }}
            style={{
              alignItems: 'center',
              backgroundColor: selected ? theme.color['brand.primary'] : 'transparent',
              borderRadius: theme.radius.pill,
              flex: 1,
              justifyContent: 'center',
              minHeight: theme.spacing['8'],
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                ...textStyle(theme, 'badge'),
                color: selected ? theme.color['text.onBrand'] : theme.color['text.muted'],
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
