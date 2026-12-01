import { ScrollView } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { Chip } from './Chip';

export interface FilterChipOption {
  value: string;
  label: string;
}

export interface FilterChipRailProps {
  options: readonly FilterChipOption[];
  value?: string;
  onChange: (value: string) => void;
  testID?: string;
}

export function FilterChipRail({ options, value, onChange, testID }: FilterChipRailProps) {
  const theme = useAppTheme();

  return (
    <ScrollView
      contentContainerStyle={{ gap: theme.spacing['2'] }}
      horizontal
      showsHorizontalScrollIndicator={false}
      testID={testID}
    >
      {options.map((option) => (
        <Chip
          key={option.value}
          label={option.label}
          onPress={() => onChange(option.value)}
          selected={option.value === value}
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: theme.spacing['8'],
          }}
          testID={testID ? `${testID}-${option.value}` : undefined}
        />
      ))}
    </ScrollView>
  );
}
