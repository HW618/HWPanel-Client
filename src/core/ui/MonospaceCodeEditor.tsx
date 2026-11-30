import { ScrollView, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { textStyle } from './style';

export interface MonospaceCodeEditorProps {
  value: string;
  onChangeText?: (value: string) => void;
  editable?: boolean;
  /** 1-based line number to mark as invalid. */
  errorLine?: number;
  placeholder?: string;
  minHeight?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function MonospaceCodeEditor({
  value,
  onChangeText,
  editable = true,
  errorLine,
  placeholder,
  minHeight,
  style,
  testID,
}: MonospaceCodeEditorProps) {
  const theme = useAppTheme();
  const lineCount = Math.max(1, value.split('\n').length);
  const numbers = Array.from({ length: lineCount }, (_, index) => index + 1);

  return (
    <View
      style={[
        {
          backgroundColor: theme.color['bg.codeBlock'],
          borderColor: theme.color['border.control'],
          borderRadius: theme.radius.md,
          borderWidth: theme.borderWidth.hairline,
          flexDirection: 'row',
          gap: theme.spacing['2'],
          minHeight: minHeight ?? theme.spacing['8'] * 7,
          padding: theme.spacing['2'],
        },
        style,
      ]}
    >
      <View style={{ alignItems: 'flex-end' }}>
        {numbers.map((line) => {
          const invalid = line === errorLine;
          return (
            <View
              key={line}
              style={{
                backgroundColor: invalid ? theme.color['status.dangerBg'] : 'transparent',
                borderRadius: theme.radius.xs,
                paddingHorizontal: theme.spacing['1'],
              }}
              testID={`line-${line}`}
            >
              <Text
                style={{
                  ...textStyle(theme, 'code'),
                  color: invalid ? theme.color['status.dangerText'] : theme.color['text.muted'],
                  padding: 0,
                  textAlign: 'right',
                }}
              >
                {line}
              </Text>
            </View>
          );
        })}
      </View>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
      >
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          editable={editable}
          multiline
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.color['text.muted']}
          scrollEnabled={false}
          style={{
            ...textStyle(theme, 'code'),
            color: theme.color['text.code'],
            flex: 1,
            minHeight: (minHeight ?? theme.spacing['8'] * 7) - theme.spacing['4'],
            padding: 0,
            textAlignVertical: 'top',
          }}
          testID={testID ?? 'code-editor'}
          value={value}
        />
      </ScrollView>
    </View>
  );
}
