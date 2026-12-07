import { useState } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { BottomSheet } from './BottomSheet';
import { FormField } from './FormField';
import { ChevronDownIcon } from './icons/ChevronDownIcon';
import { textStyle } from './style';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface SelectFieldProps {
  label: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Controlled select built on the shared bottom sheet. Visual state follows
 * `TextField`: soft surface, hairline border, danger border on error.
 */
export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder,
  required = false,
  hint,
  error,
  disabled = false,
  style,
  testID,
}: SelectFieldProps) {
  const theme = useAppTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <FormField
      error={error}
      hint={hint}
      label={label}
      required={required}
      style={style}
      testID={testID}
    >
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        testID={testID ? `${testID}-trigger` : undefined}
        style={{
          alignItems: 'center',
          backgroundColor: disabled
            ? theme.color['bg.surfaceMuted']
            : theme.color['bg.surfaceSoft'],
          borderColor: error ? theme.color['status.danger'] : theme.color['border.hairline'],
          borderRadius: theme.radius.md,
          borderWidth: theme.borderWidth.hairline,
          flexDirection: 'row',
          gap: theme.spacing['2'],
          minHeight: theme.spacing['8'],
          opacity: disabled ? theme.opacity : 1,
          paddingHorizontal: theme.spacing['3'],
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            ...textStyle(theme, 'body'),
            color: selected ? theme.color['text.primary'] : theme.color['text.muted'],
            flex: 1,
          }}
        >
          {selected?.label ?? placeholder ?? ''}
        </Text>
        <ChevronDownIcon
          color={theme.color['text.muted']}
          size={theme.iconSize.sm}
          strokeWidth={theme.borderWidth.iconStroke}
        />
      </Pressable>

      <BottomSheet
        onClose={() => setOpen(false)}
        title={label}
        visible={open}
        testID={testID ? `${testID}-sheet` : undefined}
      >
        <View style={{ gap: theme.spacing['1'] }}>
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: option.disabled, selected: isSelected }}
                disabled={option.disabled}
                key={option.value}
                onPress={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                testID={testID ? `${testID}-option-${option.value}` : undefined}
                style={{
                  borderRadius: theme.radius.md,
                  gap: theme.spacing['1'],
                  minHeight: theme.spacing['8'],
                  opacity: option.disabled ? theme.opacity : 1,
                  paddingHorizontal: theme.spacing['3'],
                  paddingVertical: theme.spacing['2'],
                }}
              >
                <View
                  style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}
                >
                  <Text
                    style={{
                      ...textStyle(theme, 'bodyMedium'),
                      color: isSelected
                        ? theme.color['brand.primary']
                        : theme.color['text.primary'],
                      flex: 1,
                    }}
                  >
                    {option.label}
                  </Text>
                  {isSelected ? (
                    <Text
                      style={{
                        ...textStyle(theme, 'bodyMedium'),
                        color: theme.color['brand.primary'],
                      }}
                    >
                      ✓
                    </Text>
                  ) : null}
                </View>
                {option.description ? (
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                  >
                    {option.description}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
    </FormField>
  );
}
