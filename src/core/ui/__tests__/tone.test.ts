import { themes } from '@/core/theme';

import { loadTone, toneColors } from '../tone';

describe('loadTone', () => {
  it.each([
    [0, 'normal'],
    [69.9, 'normal'],
    [70, 'warning'],
    [89.9, 'warning'],
    [90, 'danger'],
    [100, 'danger'],
  ] as const)('%p -> %s', (percent, tone) => {
    expect(loadTone(percent)).toBe(tone);
  });
});

describe('toneColors', () => {
  const theme = themes.light;

  it('maps success to status.success tokens', () => {
    expect(toneColors(theme, 'success')).toEqual({
      background: theme.color['status.successBg'],
      text: theme.color['status.successText'],
      foreground: theme.color['status.success'],
    });
  });

  it('maps warning to status.warning tokens', () => {
    expect(toneColors(theme, 'warning')).toEqual({
      background: theme.color['status.warningBg'],
      text: theme.color['status.warningText'],
      foreground: theme.color['status.warning'],
    });
  });

  it('maps danger to status.danger tokens', () => {
    expect(toneColors(theme, 'danger')).toEqual({
      background: theme.color['status.dangerBg'],
      text: theme.color['status.dangerText'],
      foreground: theme.color['status.danger'],
    });
  });

  it('maps neutral to surfaceSoft/text.muted', () => {
    expect(toneColors(theme, 'neutral')).toEqual({
      background: theme.color['bg.surfaceSoft'],
      text: theme.color['text.muted'],
      foreground: theme.color['text.muted'],
    });
  });

  it('maps brand to brand tokens', () => {
    expect(toneColors(theme, 'brand')).toEqual({
      background: theme.color['brand.soft'],
      text: theme.color['brand.onSoft'],
      foreground: theme.color['brand.primary'],
    });
  });
});
