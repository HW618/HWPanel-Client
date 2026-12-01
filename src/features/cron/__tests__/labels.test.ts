// i18n-allow-cjk-file -- assertions pin the zh-CN labels.
import { i18n } from '@/core/i18n';

import { cronTypeLabel, formatCronDuration, scheduleText } from '../labels';

const t = i18n.t.bind(i18n) as unknown as (
  key: string,
  params?: Record<string, string | number>,
) => string;

describe('cron labels', () => {
  it('translates known task types and falls back to the raw key', () => {
    expect(cronTypeLabel('shell', t)).toBe('Shell 脚本');
    expect(cronTypeLabel('website', t)).toBe('网站备份');
    expect(cronTypeLabel('customType', t)).toBe('customType');
  });

  it('formats durations', () => {
    expect(formatCronDuration(0, t)).toBe('不到 1 秒');
    expect(formatCronDuration(999, t)).toBe('不到 1 秒');
    expect(formatCronDuration(1500, t)).toBe('2 秒');
    expect(formatCronDuration(65_000, t)).toBe('1 分 5 秒');
    expect(formatCronDuration(3_725_000, t)).toBe('1 小时 2 分');
  });

  it('describes every segment of a compound spec', () => {
    expect(scheduleText('0 3 * * *', t)).toBe('每天 03:00');
    expect(scheduleText('0 3 * * * && 0 4 * * *', t)).toBe('每天 03:00 · 每天 04:00');
    expect(scheduleText('bad', t)).toBe('bad');
  });
});
