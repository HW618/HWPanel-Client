// i18n-allow-cjk-file -- assertions pin the generated zh-CN schedule copy.
import { i18n } from '@/core/i18n';

import { humanizeCron, type CronTranslate } from '../humanize';

const t = i18n.t.bind(i18n) as unknown as CronTranslate;

describe('humanizeCron', () => {
  it.each([
    ['* * * * *', '每分钟'],
    ['*/5 * * * *', '每 5 分钟'],
    ['0 * * * *', '每小时整点'],
    ['15 * * * *', '每小时第 15 分钟'],
    ['15 */6 * * *', '每 6 小时第 15 分钟'],
    ['0 3 * * *', '每天 03:00'],
    ['30 2 */2 * *', '每 2 天 02:30'],
    ['0 3 * * 1', '每周一 03:00'],
    ['0 3 * * 0', '每周日 03:00'],
    ['0 0 1 * *', '每月 1 日 00:00'],
    ['@every 10m', '每 10 分钟'],
    ['@every 30s', '每 30 秒'],
  ])('describes %s', (expr, expected) => {
    expect(humanizeCron(expr, t)).toBe(expected);
  });

  it.each(['0 3 * * 1,3', '0 0 1 1 *', '0 3 * * 7', '90 * * * *', 'not a cron', ''])(
    'falls back to the raw expression for %s',
    (expr) => {
      expect(humanizeCron(expr, t)).toBe(expr);
    },
  );
});
