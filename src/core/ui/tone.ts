import { appConfig, type Theme } from '@/core/theme';

export type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'brand';
export type LoadTone = 'normal' | 'warning' | 'danger';
export type GaugeDimension = 'cpu' | 'memory' | 'disk';

export interface ToneColors {
  background: string;
  text: string;
  foreground: string;
}

const WARNING_AT = appConfig.loadThresholds.normalMax + 1;
const DANGER_AT = appConfig.loadThresholds.warningMax + 1;

const CHART_TOKEN = {
  cpu: 'chart.cpu',
  memory: 'chart.memory',
  disk: 'chart.disk',
} as const;

/**
 * Threshold contract (contracts/domain/thresholds.md §1):
 * 69.9 normal, 70 warning, 89.9 warning, 90 danger. Values are judged raw.
 */
export function loadTone(percent: number): LoadTone {
  if (percent >= DANGER_AT) {
    return 'danger';
  }
  if (percent >= WARNING_AT) {
    return 'warning';
  }
  return 'normal';
}

export function toneColors(theme: Theme, tone: Tone): ToneColors {
  switch (tone) {
    case 'success':
      return {
        background: theme.color['status.successBg'],
        text: theme.color['status.successText'],
        foreground: theme.color['status.success'],
      };
    case 'warning':
      return {
        background: theme.color['status.warningBg'],
        text: theme.color['status.warningText'],
        foreground: theme.color['status.warning'],
      };
    case 'danger':
      return {
        background: theme.color['status.dangerBg'],
        text: theme.color['status.dangerText'],
        foreground: theme.color['status.danger'],
      };
    case 'neutral':
      return {
        background: theme.color['bg.surfaceSoft'],
        text: theme.color['text.muted'],
        foreground: theme.color['text.muted'],
      };
    case 'brand':
      return {
        background: theme.color['brand.soft'],
        text: theme.color['brand.onSoft'],
        foreground: theme.color['brand.primary'],
      };
    default:
      throw new Error(`Unknown tone: ${String(tone)}`);
  }
}

export function gaugeColor(theme: Theme, dimension: GaugeDimension, percent: number): string {
  const tone = loadTone(percent);
  if (tone === 'danger') {
    return theme.color['status.danger'];
  }
  if (tone === 'warning') {
    return theme.color['status.warning'];
  }
  return theme.color[CHART_TOKEN[dimension]];
}
