import { Pressable, Text, View } from 'react-native';

import { useAppTheme } from '@/core/theme';
import { Card, textStyle } from '@/core/ui';

import { RowGlyph, type RowGlyphName } from './RowGlyph';

export interface GroupedRow {
  id: string;
  title: string;
  subtitle?: string;
  trailing?: string;
  glyph: RowGlyphName;
  onPress?: () => void;
  disabled?: boolean;
  testID?: string;
}

export interface GroupedListCardProps {
  title: string;
  rows: readonly GroupedRow[];
  testID?: string;
}

/** Sectioned rows inside one card (design 09a GroupedListCard). */
export function GroupedListCard({ title, rows, testID }: GroupedListCardProps) {
  const theme = useAppTheme();

  return (
    <Card padded={false} testID={testID}>
      <Text
        style={{
          ...textStyle(theme, 'sectionTitle'),
          color: theme.color['text.primary'],
          paddingHorizontal: theme.spacing.cardPadding,
          paddingTop: theme.spacing['3'],
        }}
      >
        {title}
      </Text>
      {rows.map((row, index) => {
        const content = (
          <>
            <View
              style={{
                alignItems: 'center',
                backgroundColor: theme.color['bg.surfaceSoft'],
                borderRadius: theme.radius.md,
                height: theme.spacing['8'],
                justifyContent: 'center',
                width: theme.spacing['8'],
              }}
            >
              <RowGlyph
                color={theme.color['text.muted']}
                name={row.glyph}
                size={theme.iconSize.md}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            </View>
            <View style={{ flex: 1, gap: theme.spacing['1'] }}>
              <Text
                style={{
                  ...textStyle(theme, 'bodyMedium'),
                  color: theme.color['text.primary'],
                }}
              >
                {row.title}
              </Text>
              {row.subtitle != null && row.subtitle.length > 0 ? (
                <Text
                  style={{
                    ...textStyle(theme, 'caption'),
                    color: theme.color['text.muted'],
                  }}
                >
                  {row.subtitle}
                </Text>
              ) : null}
            </View>
            {row.trailing != null && row.trailing.length > 0 ? (
              <Text
                numberOfLines={1}
                style={{
                  ...textStyle(theme, 'caption'),
                  color: theme.color['text.subtle'],
                  maxWidth: '40%',
                  textAlign: 'right',
                }}
              >
                {row.trailing}
              </Text>
            ) : null}
            {row.onPress != null ? (
              <RowGlyph
                color={theme.color['text.subtle']}
                name="chevron"
                size={theme.iconSize.sm}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            ) : null}
          </>
        );

        const rowStyle = {
          alignItems: 'center' as const,
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: index === 0 ? 0 : theme.borderWidth.hairline,
          flexDirection: 'row' as const,
          gap: theme.spacing['3'],
          minHeight: theme.spacing['8'] + theme.spacing['5'],
          paddingHorizontal: theme.spacing.cardPadding,
          paddingVertical: theme.spacing['2'],
        };

        if (row.onPress == null || row.disabled === true) {
          return (
            <View key={row.id} style={rowStyle} testID={row.testID}>
              {content}
            </View>
          );
        }

        return (
          <Pressable
            accessibilityRole="button"
            key={row.id}
            onPress={row.onPress}
            style={({ pressed }) => [
              rowStyle,
              pressed && { backgroundColor: theme.color['bg.surfaceSoft'] },
            ]}
            testID={row.testID}
          >
            {content}
          </Pressable>
        );
      })}
    </Card>
  );
}
