import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { Button } from './Button';
import { textStyle } from './style';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  testID,
}: EmptyStateProps) {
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
      {icon}
      <Text
        style={{
          ...textStyle(theme, 'sectionTitle'),
          color: theme.color['text.primary'],
          textAlign: 'center',
        }}
      >
        {title}
      </Text>
      {description ? (
        <Text
          style={{
            ...textStyle(theme, 'body'),
            color: theme.color['text.muted'],
            textAlign: 'center',
          }}
        >
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} style={{ alignSelf: 'center' }} />
      ) : null}
    </View>
  );
}
