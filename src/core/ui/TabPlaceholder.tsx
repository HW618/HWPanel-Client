import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/core/theme';

interface TabPlaceholderProps {
  /** Already translated by the caller. */
  title: string;
  body: string;
}

/**
 * T01 scaffold surface for each tab root. Real screens arrive with their own
 * slices; this keeps the 5-tab shell honest (no fake interactions).
 */
export function TabPlaceholder({ title, body }: TabPlaceholderProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.color['bg.canvas'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['6'],
          gap: theme.spacing['2'],
        },
      ]}
    >
      <Text
        accessibilityRole="header"
        style={{
          color: theme.color['text.primary'],
          fontFamily: theme.typography.pageTitle.fontFamily,
          fontSize: theme.typography.pageTitle.fontSize,
          fontWeight: theme.typography.pageTitle.fontWeight,
          letterSpacing: theme.typography.pageTitle.letterSpacing,
          lineHeight: theme.typography.pageTitle.lineHeight,
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          color: theme.color['text.muted'],
          fontFamily: theme.typography.body.fontFamily,
          fontSize: theme.typography.body.fontSize,
          fontWeight: theme.typography.body.fontWeight,
          letterSpacing: theme.typography.body.letterSpacing,
          lineHeight: theme.typography.body.lineHeight,
        }}
      >
        {body}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
