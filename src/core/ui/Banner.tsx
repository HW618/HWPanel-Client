import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme, type Theme } from '@/core/theme';

import { textStyle } from './style';
import { toneColors, type ToneColors } from './tone';

export type BannerTone = 'info' | 'success' | 'warning' | 'danger';

export interface BannerProps {
  /** `info` is the neutral brand-notice tone used by read-only strips. */
  tone?: BannerTone;
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function bannerColors(theme: Theme, tone: BannerTone): ToneColors {
  return toneColors(theme, tone === 'info' ? 'brand' : tone);
}

function glyphOf(tone: BannerTone): string {
  switch (tone) {
    case 'success':
      return '✓';
    case 'warning':
    case 'danger':
      return '!';
    case 'info':
    default:
      return 'i';
  }
}

/**
 * Inline result / notice banner (design-spec §6 `HwBanner`). Tone maps to the
 * semantic status tokens; `info` reuses the brand-soft notice pair.
 */
export function Banner({
  tone = 'info',
  title,
  message,
  actionLabel,
  onAction,
  style,
  testID,
}: BannerProps) {
  const theme = useAppTheme();
  const colors = bannerColors(theme, tone);

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        {
          alignItems: 'flex-start',
          backgroundColor: colors.background,
          borderRadius: theme.radius.sm,
          flexDirection: 'row',
          gap: theme.spacing['2'],
          paddingHorizontal: theme.spacing['3'],
          paddingVertical: theme.spacing['3'],
        },
        style,
      ]}
      testID={testID}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: theme.color['bg.surface'],
          borderRadius: theme.radius.pill,
          height: theme.iconSize.md,
          justifyContent: 'center',
          width: theme.iconSize.md,
        }}
      >
        <Text
          style={{
            color: colors.foreground,
            fontFamily: theme.typography.badge.fontFamily,
            fontSize: theme.typography.badge.fontSize,
            fontWeight: theme.typography.badge.fontWeight,
            lineHeight: theme.typography.badge.lineHeight,
          }}
        >
          {glyphOf(tone)}
        </Text>
      </View>
      <View style={{ flex: 1, gap: theme.spacing['1'] }}>
        {title ? (
          <Text
            style={{
              ...textStyle(theme, 'bodyMedium'),
              color: colors.text,
            }}
          >
            {title}
          </Text>
        ) : null}
        <Text style={{ ...textStyle(theme, 'caption'), color: colors.text }}>{message}</Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityLabel={actionLabel}
          accessibilityRole="button"
          hitSlop={theme.spacing['2']}
          onPress={onAction}
          testID={testID ? `${testID}-action` : undefined}
        >
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: colors.text,
              fontWeight: theme.typography.bodyMedium.fontWeight,
              textDecorationLine: 'underline',
            }}
          >
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
