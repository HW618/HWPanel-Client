import { Text, View } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { Button } from './Button';
import { AlertIcon } from './icons/AlertIcon';
import { textStyle } from './style';

export interface ErrorStateProps {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  testID?: string;
}

export function ErrorState({
  title,
  message,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
  testID,
}: ErrorStateProps) {
  const theme = useAppTheme();

  return (
    <View
      style={{
        alignItems: 'center',
        gap: theme.spacing['3'],
        padding: theme.spacing['6'],
      }}
      testID={testID}
    >
      <AlertIcon
        color={theme.color['status.danger']}
        size={theme.iconSize.empty}
        strokeWidth={theme.borderWidth.iconStroke}
      />
      <Text
        style={{
          ...textStyle(theme, 'sectionTitle'),
          color: theme.color['text.primary'],
          textAlign: 'center',
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          ...textStyle(theme, 'body'),
          color: theme.color['text.muted'],
          textAlign: 'center',
        }}
      >
        {message}
      </Text>
      <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
        {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} /> : null}
        {secondaryLabel && onSecondary ? (
          <Button label={secondaryLabel} onPress={onSecondary} variant="ghost" />
        ) : null}
      </View>
    </View>
  );
}
