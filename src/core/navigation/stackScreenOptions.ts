import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

import { useAppTheme } from '@/core/theme';

/**
 * The one transition every Stack uses (contracts/local/routes.md §2).
 * Platform defaults differ (Android slides from the bottom and exposes the
 * previous screen plus a grey scene), so animation and canvas background are
 * pinned explicitly from theme tokens instead of inheriting navigator defaults.
 */
export function useStackScreenOptions(): NativeStackNavigationOptions {
  const theme = useAppTheme();

  return {
    animation: 'slide_from_right',
    animationDuration: theme.motion.duration.page,
    contentStyle: { backgroundColor: theme.color['bg.canvas'] },
    headerShown: false,
  };
}
