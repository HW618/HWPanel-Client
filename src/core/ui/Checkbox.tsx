import { Pressable, Text, View } from 'react-native';

import { layoutConfig, useAppTheme } from '@/core/theme';

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  testID?: string;
}

export function Checkbox({
  checked,
  onChange,
  label,
  accessibilityLabel,
  disabled = false,
  testID,
}: CheckboxProps) {
  const theme = useAppTheme();

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: theme.spacing['2'],
        minHeight: layoutConfig.touchTargetMin,
        opacity: disabled ? theme.opacity : 1,
      }}
      testID={testID}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: checked ? theme.color['brand.primary'] : 'transparent',
          borderColor: checked ? theme.color['brand.primary'] : theme.color['border.control'],
          borderRadius: theme.radius.xs,
          borderWidth: theme.borderWidth.hairline,
          height: theme.iconSize.md,
          justifyContent: 'center',
          width: theme.iconSize.md,
        }}
      >
        {checked ? (
          <Text
            style={{
              color: theme.color['text.onBrand'],
              fontFamily: theme.typography.body.fontFamily,
              fontSize: theme.typography.body.fontSize,
              lineHeight: theme.typography.body.lineHeight,
            }}
          >
            ✓
          </Text>
        ) : null}
      </View>
      {label ? (
        <Text
          style={{
            color: theme.color['text.primary'],
            fontFamily: theme.typography.body.fontFamily,
            fontSize: theme.typography.body.fontSize,
            fontWeight: theme.typography.body.fontWeight,
            lineHeight: theme.typography.body.lineHeight,
          }}
        >
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}
