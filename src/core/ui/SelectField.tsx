import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { layoutConfig, useAppTheme } from '@/core/theme';

import { BottomSheet } from './BottomSheet';
import { textStyle } from './style';

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectFieldProps {
  label: string;
  value?: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  hint?: string;
  disabled?: boolean;
  testID?: string;
}

/** Accessible panel-style dropdown that works consistently on iOS and Android. */
export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder,
  error,
  hint,
  disabled = false,
  testID,
}: SelectFieldProps) {
  const theme = useAppTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <View style={{ gap: theme.spacing['2'] }}>
      <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.secondary'] }}>
        {label}
      </Text>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          alignItems: 'center',
          backgroundColor: disabled ? theme.color['bg.surfaceMuted'] : theme.color['bg.surface'],
          borderColor: error ? theme.color['status.dangerBorder'] : theme.color['border.control'],
          borderRadius: theme.radius.md,
          borderWidth: theme.borderWidth.hairline,
          flexDirection: 'row',
          gap: theme.spacing['2'],
          minHeight: layoutConfig.touchTargetMin,
          opacity: pressed ? theme.opacity : 1,
          paddingHorizontal: theme.spacing['3'],
        })}
        testID={testID}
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
        <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.subtle'] }}>⌄</Text>
      </Pressable>
      {error ? (
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {hint}
        </Text>
      ) : null}
      <BottomSheet
        onClose={() => setOpen(false)}
        testID={testID ? `${testID}-sheet` : undefined}
        title={label}
        visible={open}
      >
        <ScrollView
          contentContainerStyle={{ gap: theme.spacing['1'] }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={{ maxHeight: '75%' }}
        >
          {options.length === 0 ? (
            <Text
              style={{
                ...textStyle(theme, 'body'),
                color: theme.color['text.muted'],
                paddingVertical: theme.spacing['4'],
              }}
            >
              {placeholder ?? ''}
            </Text>
          ) : (
            options.map((option) => {
              const active = option.value === value;
              return (
                <Pressable
                  accessibilityLabel={option.label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  key={option.value}
                  onPress={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  style={({ pressed }) => ({
                    alignItems: 'center',
                    backgroundColor: pressed ? theme.color['bg.surfaceSoft'] : 'transparent',
                    borderRadius: theme.radius.md,
                    flexDirection: 'row',
                    gap: theme.spacing['3'],
                    minHeight: layoutConfig.touchTargetMin,
                    paddingHorizontal: theme.spacing['3'],
                  })}
                  testID={testID ? `${testID}-option-${option.value}` : undefined}
                >
                  <Text
                    style={{
                      ...textStyle(theme, 'body'),
                      color: active ? theme.color['brand.primary'] : theme.color['text.primary'],
                      flex: 1,
                    }}
                  >
                    {option.label}
                  </Text>
                  {active ? (
                    <Text
                      style={{
                        ...textStyle(theme, 'body'),
                        color: theme.color['brand.primary'],
                      }}
                    >
                      ✓
                    </Text>
                  ) : null}
                </Pressable>
              );
            })
          )}
        </ScrollView>
      </BottomSheet>
    </View>
  );
}
