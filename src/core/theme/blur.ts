/**
 * expo-blur `intensity` calibration.
 *
 * Token source: docs/design/tokens.json `blur` (tabBar 18px, pill 12px). The
 * token value is a Gaussian blur radius while expo-blur's `intensity` is a
 * 0-100 relative strength, so they are not interchangeable.
 *
 * TODO(verify): the values below are provisional. AppTabBar renders BlurView
 * with them today; re-calibrate on a physical device (contracts/local/tokens.md
 * §6) and update this file.
 */
export const BLUR_INTENSITY = {
  tabBar: 55,
  pill: 40,
} as const;
