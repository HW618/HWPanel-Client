// AUTO-GENERATED FILE. DO NOT EDIT.
// Source: docs/design/tokens.json (v1.0.2)
// Regenerate with `npm run tokens:build`; CI verifies `npm run tokens:check`.
export const lightSemantic = {
  'bg.canvas': '#F2F3F6',
  'bg.heroGradientStart': '#DDE4F5',
  'bg.heroGradientMid': '#EDF0F7',
  'bg.heroGradientEnd': '#F2F3F6',
  'bg.surface': '#FFFFFF',
  'bg.surfaceSoft': '#F5F6F9',
  'bg.surfaceMuted': '#F8F9FB',
  'bg.segmentedTrack': '#E9EDF4',
  'bg.tabBarGlass': 'rgba(255, 255, 255, 0.88)',
  'bg.pillGlass': 'rgba(255, 255, 255, 0.82)',
  'bg.codeBlock': '#0F1420',
  'bg.overlay': 'rgba(15, 23, 42, 0.44)',
  'text.primary': '#171B26',
  'text.secondary': '#343B4B',
  'text.muted': '#596070',
  'text.subtle': '#666D7B',
  'text.onBrand': '#FFFFFF',
  'text.code': '#E5ECFF',
  'border.hairline': '#E9ECF2',
  'border.control': '#D9DDE5',
  'brand.primary': '#2F6BFF',
  'brand.pressed': '#2057DD',
  'brand.soft': '#EDF3FF',
  'brand.onSoft': '#2057DD',
  'status.success': '#22C55E',
  'status.successBg': '#EAF9F0',
  'status.successText': '#137A3C',
  'status.warning': '#F59E0B',
  'status.warningBg': '#FFF5E3',
  'status.warningText': '#996008',
  'status.danger': '#EF4444',
  'status.dangerBg': '#FFEDED',
  'status.dangerBorder': '#FEE2E2',
  'status.dangerText': '#C63434',
  'chart.track': '#EDF0F4',
  'chart.grid': '#E5E9F0',
  'chart.axis': '#666D7B',
  'chart.cpu': '#2F6BFF',
  'chart.memory': '#27A4C4',
  'chart.disk': '#6366F1',
  'chart.netUp': '#2F6BFF',
  'chart.netDown': '#22C55E',
  'skeleton.base': '#E8ECF3',
  'skeleton.shimmer': '#F5F7FB',
  'state.pressOverlay': 'rgba(23, 27, 38, 0.05)',
} as const;
export const darkSemantic = {
  'bg.canvas': '#0D1017',
  'bg.heroGradientStart': '#15213B',
  'bg.heroGradientMid': '#101625',
  'bg.heroGradientEnd': '#0D1017',
  'bg.surface': '#171C28',
  'bg.surfaceSoft': '#1F2636',
  'bg.surfaceMuted': '#131722',
  'bg.segmentedTrack': '#1C2333',
  'bg.tabBarGlass': 'rgba(23, 28, 40, 0.88)',
  'bg.pillGlass': 'rgba(31, 38, 54, 0.82)',
  'bg.codeBlock': '#090C12',
  'bg.overlay': 'rgba(0, 0, 0, 0.64)',
  'text.primary': '#F3F6FC',
  'text.secondary': '#CDD5E3',
  'text.muted': '#9AA4B8',
  'text.subtle': '#8892A6',
  'text.onBrand': '#FFFFFF',
  'text.code': '#E5ECFF',
  'border.hairline': '#262E40',
  'border.control': '#39445C',
  'brand.primary': '#4D82FF',
  'brand.pressed': '#356BF0',
  'brand.soft': 'rgba(77, 130, 255, 0.16)',
  'brand.onSoft': '#8FB2FF',
  'status.success': '#34D399',
  'status.successBg': 'rgba(34, 197, 94, 0.16)',
  'status.successText': '#6EE7B7',
  'status.warning': '#FBBF24',
  'status.warningBg': 'rgba(245, 158, 11, 0.16)',
  'status.warningText': '#FCD34D',
  'status.danger': '#F87171',
  'status.dangerBg': 'rgba(239, 68, 68, 0.16)',
  'status.dangerBorder': 'rgba(248, 113, 113, 0.30)',
  'status.dangerText': '#FCA5A5',
  'chart.track': '#262F42',
  'chart.grid': '#232B3D',
  'chart.axis': '#8892A6',
  'chart.cpu': '#4D82FF',
  'chart.memory': '#38BDF8',
  'chart.disk': '#818CF8',
  'chart.netUp': '#4D82FF',
  'chart.netDown': '#34D399',
  'skeleton.base': '#1E2534',
  'skeleton.shimmer': '#293246',
  'state.pressOverlay': 'rgba(243, 246, 252, 0.06)',
} as const;
export type SemanticKey = keyof typeof lightSemantic;

export const lightGradients = {
  'bg.heroGradient': [
    {
      color: '#DDE4F5',
      position: 0,
    },
    {
      color: '#EDF0F7',
      position: 0.22,
    },
    {
      color: '#F2F3F6',
      position: 0.48,
    },
  ],
} as const;
export const darkGradients = {
  'bg.heroGradient': [
    {
      color: '#15213B',
      position: 0,
    },
    {
      color: '#101625',
      position: 0.22,
    },
    {
      color: '#0D1017',
      position: 0.48,
    },
  ],
} as const;
export type GradientKey = keyof typeof lightGradients;

export interface GradientStop {
  readonly color: string;
  readonly position: number;
}

export interface TypeScaleSpec {
  readonly fontFamily: 'sans' | 'mono';
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly fontWeight: 400 | 500 | 600 | 700;
  readonly letterSpacing: number;
  readonly fontVariant?: readonly 'tabular-nums'[];
}

export const typography = {
  pageTitle: {
    fontFamily: 'sans',
    fontSize: 28,
    lineHeight: 35,
    fontWeight: 700,
    letterSpacing: -0.6,
  },
  navTitle: {
    fontFamily: 'sans',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: 600,
    letterSpacing: -0.2,
  },
  sectionTitle: {
    fontFamily: 'sans',
    fontSize: 18,
    lineHeight: 24,
    fontWeight: 600,
    letterSpacing: -0.3,
  },
  cardTitle: {
    fontFamily: 'sans',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: 600,
    letterSpacing: -0.15,
  },
  body: {
    fontFamily: 'sans',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: 400,
    letterSpacing: 0,
  },
  bodyMedium: {
    fontFamily: 'sans',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
    letterSpacing: 0,
  },
  caption: {
    fontFamily: 'sans',
    fontSize: 12,
    lineHeight: 17,
    fontWeight: 400,
    letterSpacing: 0,
  },
  badge: {
    fontFamily: 'sans',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: 600,
    letterSpacing: 0,
  },
  metricLabel: {
    fontFamily: 'sans',
    fontSize: 12,
    lineHeight: 17,
    fontWeight: 600,
    letterSpacing: 0,
  },
  tabLabel: {
    fontFamily: 'sans',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 500,
    letterSpacing: 0,
  },
  metricLarge: {
    fontFamily: 'sans',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: 700,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
  code: {
    fontFamily: 'mono',
    fontSize: 12,
    lineHeight: 19,
    fontWeight: 400,
    letterSpacing: 0,
  },
} as const;
export type TypeScaleKey = keyof typeof typography;

export const spacing = {
  '1': 4,
  '2': 8,
  '3': 12,
  '4': 16,
  '5': 20,
  '6': 24,
  '8': 32,
  '12': 48,
  pageHorizontal: 16,
  cardPadding: 16,
  cardGap: 12,
  sectionGap: 20,
  quickEntryTile: 48,
} as const;
export type SpacingKey = keyof typeof spacing;

export const radius = {
  xs: 7,
  sm: 12,
  md: 16,
  lg: 22,
  xl: 26,
  pill: 999,
} as const;
export type RadiusKey = keyof typeof radius;

export const borderWidth = {
  hairline: 1,
  focus: 2,
  iconStroke: 1.7,
} as const;
export type BorderWidthKey = keyof typeof borderWidth;

export const iconSize = {
  sm: 16,
  md: 20,
  lg: 24,
  tab: 26,
  quick: 32,
  empty: 32,
} as const;
export type IconSizeKey = keyof typeof iconSize;

export const blurRadius = {
  tabBar: 18,
  pill: 12,
} as const;
export type BlurKey = keyof typeof blurRadius;

export const opacityTokens = {
  disabled: 0.45,
  offlineCard: 0.86,
} as const;
export type OpacityKey = keyof typeof opacityTokens;

export const zIndex = {
  base: 0,
  sticky: 10,
  tabBar: 30,
  sheet: 60,
  dialog: 80,
  toast: 95,
} as const;
export type ZIndexKey = keyof typeof zIndex;

export interface ShadowSpec {
  readonly shadowOffset: { readonly width: number; readonly height: number };
  readonly shadowRadius: number;
  readonly shadowColor: string;
  readonly shadowOpacity: number;
  readonly elevation: number;
  readonly topHighlightBorder?: string;
}

export const elevation = {
  light: {
    card: {
      shadowOffset: {
        width: 0,
        height: 8,
      },
      shadowRadius: 24,
      shadowColor: 'rgb(20, 30, 60)',
      shadowOpacity: 0.06,
      elevation: 2,
    },
    floating: {
      shadowOffset: {
        width: 0,
        height: 12,
      },
      shadowRadius: 32,
      shadowColor: 'rgb(20, 30, 60)',
      shadowOpacity: 0.12,
      elevation: 6,
    },
    tabBar: {
      shadowOffset: {
        width: 0,
        height: -8,
      },
      shadowRadius: 24,
      shadowColor: 'rgb(20, 30, 60)',
      shadowOpacity: 0.04,
      elevation: 8,
    },
  },
  dark: {
    card: {
      shadowOffset: {
        width: 0,
        height: 6,
      },
      shadowRadius: 20,
      shadowColor: 'rgb(0, 0, 0)',
      shadowOpacity: 0.32,
      elevation: 2,
      topHighlightBorder: 'rgba(255, 255, 255, 0.05)',
    },
    floating: {
      shadowOffset: {
        width: 0,
        height: 16,
      },
      shadowRadius: 36,
      shadowColor: 'rgb(0, 0, 0)',
      shadowOpacity: 0.48,
      elevation: 8,
    },
    tabBar: {
      shadowOffset: {
        width: 0,
        height: -8,
      },
      shadowRadius: 24,
      shadowColor: 'rgb(0, 0, 0)',
      shadowOpacity: 0.36,
      elevation: 8,
    },
  },
} as const;
export type ElevationKey = keyof typeof elevation.light;

export const motion = {
  duration: {
    fast: 160,
    page: 220,
    gauge: 420,
  },
  easing: [0.2, 0.7, 0.2, 1],
  pressScale: 0.97,
} as const;

export const layoutConfig = {
  touchTargetMin: 44,
  topBarHeight: 56,
  tabBarHeight: 56,
  ringGaugeSize: 88,
  ringStrokeWidth: 6,
  safeArea: {
    ios: {
      top: 50,
      bottom: 34,
    },
    android: {
      top: 36,
      bottom: 20,
    },
  },
} as const;

export const appConfig = {
  tabBar: {
    activeDotSize: 5,
    fixedIds: ['overview', 'settings'],
    items: [
      {
        id: 'overview',
        icon: 'gauge',
      },
      {
        id: 'containers',
        icon: 'box',
      },
      {
        id: 'apps',
        icon: 'grid',
      },
      {
        id: 'tasks',
        icon: 'clock',
      },
      {
        id: 'website',
        icon: 'globe',
      },
      {
        id: 'settings',
        icon: 'sliders',
      },
    ],
    maxColumns: 5,
    optionalLimit: 3,
  },
  loadThresholds: {
    normalMax: 69,
    warningMax: 89,
    dangerMin: 90,
  },
} as const;
