import { Switch as NativeSwitch } from 'react-native';

import { useAppTheme } from '@/core/theme';

export interface SwitchProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}

export function Switch({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
  testID,
}: SwitchProps) {
  const theme = useAppTheme();

  return (
    <NativeSwitch
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      ios_backgroundColor={theme.color['bg.segmentedTrack']}
      onValueChange={onValueChange}
      testID={testID}
      thumbColor={theme.color['bg.surface']}
      trackColor={{
        false: theme.color['bg.segmentedTrack'],
        true: theme.color['brand.primary'],
      }}
      value={value}
    />
  );
}
