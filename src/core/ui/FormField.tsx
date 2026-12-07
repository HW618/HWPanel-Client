import type { ReactNode } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { textStyle } from './style';

export interface FormFieldProps {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Shared label / hint / error container for form controls. Error copy wins
 * over the hint and is the only place the danger text token is used.
 */
export function FormField({
  label,
  required = false,
  hint,
  error,
  children,
  style,
  testID,
}: FormFieldProps) {
  const theme = useAppTheme();

  return (
    <View style={[{ gap: theme.spacing['2'] }, style]} testID={testID}>
      <View
        style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['1'] }}
      >
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.secondary'] }}>
          {label}
        </Text>
        {required ? (
          <Text
            accessibilityLabel={label}
            style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
          >
            *
          </Text>
        ) : null}
      </View>
      {children}
      {error ? (
        <Text
          style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}
          testID={testID ? `${testID}-error` : undefined}
        >
          {error}
        </Text>
      ) : hint ? (
        <Text
          style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
          testID={testID ? `${testID}-hint` : undefined}
        >
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
