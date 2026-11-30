import { Text, View } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { Card } from './Card';
import { textStyle } from './style';

export interface KeyValueRow {
  label: string;
  value: string;
  mono?: boolean;
}

export interface KeyValueCardProps {
  title?: string;
  rows: readonly KeyValueRow[];
  testID?: string;
}

export function KeyValueCard({ title, rows, testID }: KeyValueCardProps) {
  const theme = useAppTheme();

  return (
    <Card testID={testID}>
      {title ? (
        <Text
          style={{
            ...textStyle(theme, 'cardTitle'),
            color: theme.color['text.primary'],
            marginBottom: theme.spacing['2'],
          }}
        >
          {title}
        </Text>
      ) : null}
      {rows.map((row, index) => (
        <View
          key={`${row.label}-${index}`}
          style={{
            borderTopColor: theme.color['border.hairline'],
            borderTopWidth: index === 0 ? 0 : theme.borderWidth.hairline,
            flexDirection: 'row',
            gap: theme.spacing['3'],
            justifyContent: 'space-between',
            paddingVertical: theme.spacing['2'],
          }}
        >
          <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.muted'] }}>
            {row.label}
          </Text>
          <Text
            style={{
              ...textStyle(theme, row.mono ? 'code' : 'bodyMedium'),
              color: theme.color['text.primary'],
              flexShrink: 1,
              textAlign: 'right',
            }}
          >
            {row.value}
          </Text>
        </View>
      ))}
    </Card>
  );
}
