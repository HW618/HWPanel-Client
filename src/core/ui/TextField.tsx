import { useState } from 'react';
import {
  Pressable,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';

import { textStyle } from './style';

export interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  secureTextEntry?: boolean;
  editable?: boolean;
  maxLength?: number;
  keyboardType?: TextInputProps['keyboardType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoCorrect?: boolean;
  /** Monospace digits for OTP / signature fields. */
  monospace?: boolean;
  multiline?: boolean;
  numberOfLines?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
}

/** Labelled form input; visual values come only from the theme. */
export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  hint,
  error,
  secureTextEntry = false,
  editable = true,
  maxLength,
  keyboardType,
  autoCapitalize = 'none',
  autoCorrect = false,
  monospace = false,
  multiline = false,
  numberOfLines = 1,
  style,
  testID,
  accessibilityLabel,
}: TextFieldProps) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const [revealed, setRevealed] = useState(false);
  const inputID = testID ?? 'text-field';
  const secure = secureTextEntry && !revealed;

  return (
    <View style={[{ gap: theme.spacing['2'] }, style]}>
      <Text
        style={{
          ...textStyle(theme, 'caption'),
          color: theme.color['text.secondary'],
        }}
      >
        {label}
      </Text>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: editable
            ? theme.color['bg.surfaceSoft']
            : theme.color['bg.surfaceMuted'],
          borderColor: error ? theme.color['status.danger'] : theme.color['border.hairline'],
          borderRadius: theme.radius.md,
          borderWidth: theme.borderWidth.hairline,
          flexDirection: 'row',
          minHeight: theme.spacing['8'],
          paddingHorizontal: theme.spacing['3'],
        }}
      >
        <TextInput
          accessibilityLabel={accessibilityLabel ?? label}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          editable={editable}
          keyboardType={keyboardType}
          maxLength={maxLength}
          multiline={multiline}
          numberOfLines={numberOfLines}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.color['text.muted']}
          secureTextEntry={secure}
          style={{
            ...textStyle(theme, monospace ? 'code' : 'body'),
            color: theme.color['text.primary'],
            flex: 1,
            minHeight: multiline ? theme.spacing['12'] * Math.max(1, numberOfLines / 3) : undefined,
            paddingVertical: theme.spacing['2'],
            textAlignVertical: multiline ? 'top' : 'auto',
          }}
          testID={`${inputID}-input`}
          value={value}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityLabel={revealed ? t('common.hidePassword') : t('common.showPassword')}
            accessibilityRole="button"
            hitSlop={theme.spacing['2']}
            onPress={() => setRevealed((current) => !current)}
            testID={`${inputID}-visibility`}
          >
            <Text
              style={{
                ...textStyle(theme, 'caption'),
                color: theme.color['brand.primary'],
              }}
            >
              {revealed ? t('common.hidePassword') : t('common.showPassword')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text
          style={{
            ...textStyle(theme, 'caption'),
            color: theme.color['status.dangerText'],
          }}
        >
          {error}
        </Text>
      ) : hint ? (
        <Text
          style={{
            ...textStyle(theme, 'caption'),
            color: theme.color['text.muted'],
          }}
        >
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
