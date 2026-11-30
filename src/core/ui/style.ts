import type { TextStyle, ViewStyle } from 'react-native';

import type { Theme, TypeScaleKey } from '@/core/theme';

export type ShadowLevel = 'card' | 'floating' | 'tabBar';

/**
 * RN shadow/elevation props for a token shadow, without the non-RN
 * `topHighlightBorder` extension (use it as a border color instead).
 */
export function shadowStyle(theme: Theme, level: ShadowLevel = 'card'): ViewStyle {
  const { shadowOffset, shadowRadius, shadowColor, shadowOpacity, elevation } =
    theme.elevation[level];
  return { shadowOffset, shadowRadius, shadowColor, shadowOpacity, elevation };
}

export function textStyle(theme: Theme, key: TypeScaleKey): TextStyle {
  const { fontFamily, fontSize, lineHeight, fontWeight, letterSpacing, fontVariant } =
    theme.typography[key];
  return {
    fontFamily,
    fontSize,
    fontWeight,
    letterSpacing,
    lineHeight,
    ...(fontVariant ? { fontVariant: [...fontVariant] } : {}),
  };
}
