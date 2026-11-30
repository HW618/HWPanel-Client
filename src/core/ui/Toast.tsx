import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/core/theme';

import { StatusDot } from './StatusDot';
import { shadowStyle, textStyle } from './style';
import type { Tone } from './tone';

export interface ToastProps {
  message: string;
  tone?: Tone;
  visible?: boolean;
  testID?: string;
}

export function Toast({ message, tone = 'neutral', visible = true, testID }: ToastProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();

  if (!visible) {
    return null;
  }

  return (
    <View
      style={{
        ...shadowStyle(theme, 'floating'),
        alignItems: 'center',
        backgroundColor: theme.color['bg.surface'],
        borderColor: theme.color['border.hairline'],
        borderRadius: theme.radius.md,
        borderWidth: theme.borderWidth.hairline,
        bottom: insets.bottom + theme.spacing['8'],
        flexDirection: 'row',
        gap: theme.spacing['2'],
        left: theme.spacing.pageHorizontal,
        paddingHorizontal: theme.spacing.cardPadding,
        paddingVertical: theme.spacing['3'],
        position: 'absolute',
        right: theme.spacing.pageHorizontal,
        zIndex: theme.zIndex.toast,
      }}
      testID={testID}
    >
      <StatusDot tone={tone} />
      <Text
        style={{
          ...textStyle(theme, 'body'),
          color: theme.color['text.primary'],
          flex: 1,
        }}
      >
        {message}
      </Text>
    </View>
  );
}
