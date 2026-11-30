import { Platform } from 'react-native';

import { BLUR_INTENSITY } from './blur';
import {
  blurRadius,
  borderWidth,
  darkGradients,
  darkSemantic,
  elevation,
  iconSize,
  lightGradients,
  lightSemantic,
  motion,
  opacityTokens,
  radius,
  spacing,
  typography,
  zIndex,
  type BorderWidthKey,
  type ElevationKey,
  type GradientKey,
  type GradientStop,
  type IconSizeKey,
  type OpacityKey,
  type RadiusKey,
  type SemanticKey,
  type ShadowSpec,
  type SpacingKey,
  type TypeScaleKey,
  type ZIndexKey,
} from './tokens.generated';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ColorMode = 'light' | 'dark';

export interface TextStyleSpec {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  fontWeight: 400 | 500 | 600 | 700;
  letterSpacing: number;
  fontVariant?: readonly 'tabular-nums'[];
}

/**
 * RN font identifiers for the token font stacks (design-spec.md §4): iOS
 * resolves `System` to SF Pro / PingFang SC and `Menlo` to SF Mono; Android
 * resolves `sans-serif` to Roboto / Noto Sans SC and `monospace` to Roboto Mono.
 * The raw web-style stacks in tokens.json are not valid RN font names.
 */
const FONT_FAMILY = {
  sans: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: 'System',
  }) as string,
  mono: Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    default: 'monospace',
  }) as string,
} as const;

const TYPOGRAPHY = Object.fromEntries(
  Object.entries(typography).map(([key, spec]) => {
    const fontVariant = 'fontVariant' in spec ? spec.fontVariant : undefined;
    return [
      key,
      {
        fontFamily: FONT_FAMILY[spec.fontFamily],
        fontSize: spec.fontSize,
        lineHeight: spec.lineHeight,
        fontWeight: spec.fontWeight,
        letterSpacing: spec.letterSpacing,
        ...(fontVariant ? { fontVariant } : {}),
      },
    ];
  }),
) as Record<TypeScaleKey, TextStyleSpec>;

export interface Theme {
  mode: ColorMode;
  color: Record<SemanticKey, string>;
  gradients: Record<GradientKey, readonly GradientStop[]>;
  typography: Record<TypeScaleKey, TextStyleSpec>;
  spacing: Record<SpacingKey, number>;
  radius: Record<RadiusKey, number>;
  borderWidth: Record<BorderWidthKey, number>;
  iconSize: Record<IconSizeKey, number>;
  /** Calibrated expo-blur intensity, not the token's px radius (see blur.ts). */
  blur: Record<keyof typeof blurRadius, number>;
  /** Disabled-control opacity (contracts/local/tokens.md §8). */
  opacity: number;
  opacityTokens: Record<OpacityKey, number>;
  elevation: Record<ElevationKey, ShadowSpec>;
  motion: {
    duration: Record<keyof typeof motion.duration, number>;
    easing: [number, number, number, number];
    pressScale: number;
  };
  zIndex: Record<ZIndexKey, number>;
}

function buildTheme(mode: ColorMode): Theme {
  return {
    mode,
    color: mode === 'light' ? lightSemantic : darkSemantic,
    gradients: mode === 'light' ? lightGradients : darkGradients,
    typography: TYPOGRAPHY,
    spacing,
    radius,
    borderWidth,
    iconSize,
    blur: BLUR_INTENSITY,
    opacity: opacityTokens.disabled,
    opacityTokens,
    elevation: elevation[mode],
    motion: {
      duration: motion.duration,
      easing: [...motion.easing],
      pressScale: motion.pressScale,
    },
    zIndex,
  };
}

export const themes: Readonly<Record<ColorMode, Theme>> = {
  light: buildTheme('light'),
  dark: buildTheme('dark'),
};

export function createTheme(mode: ColorMode): Theme {
  return themes[mode];
}
