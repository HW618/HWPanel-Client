import { TextInput, View } from 'react-native';

import { layoutConfig, useAppTheme } from '@/core/theme';

import { SearchIcon } from './icons/SearchIcon';
import { shadowStyle } from './style';

export interface SearchPillProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  onSubmitEditing?: () => void;
  editable?: boolean;
  testID?: string;
}

export function SearchPill({
  value,
  onChangeText,
  placeholder,
  onSubmitEditing,
  editable = true,
  testID,
}: SearchPillProps) {
  const theme = useAppTheme();

  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: theme.color['bg.surface'],
        borderColor: theme.color['border.hairline'],
        borderRadius: theme.radius.pill,
        borderWidth: theme.borderWidth.hairline,
        flexDirection: 'row',
        gap: theme.spacing['2'],
        minHeight: layoutConfig.touchTargetMin,
        paddingHorizontal: theme.spacing.cardPadding,
        ...shadowStyle(theme, 'card'),
      }}
    >
      <SearchIcon
        color={theme.color['text.subtle']}
        size={theme.iconSize.md}
        strokeWidth={theme.borderWidth.iconStroke}
      />
      <TextInput
        accessibilityLabel={placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        editable={editable}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
        placeholder={placeholder}
        placeholderTextColor={theme.color['text.subtle']}
        returnKeyType="search"
        style={{
          color: theme.color['text.primary'],
          flex: 1,
          fontFamily: theme.typography.body.fontFamily,
          fontSize: theme.typography.body.fontSize,
          lineHeight: theme.typography.body.lineHeight,
          paddingVertical: theme.spacing['2'],
        }}
        testID={testID}
        value={value}
      />
    </View>
  );
}
