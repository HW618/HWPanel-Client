// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { i18n } from '@/core/i18n';

import { formatSslDate, websiteTypeLabel, type WebsiteTranslate } from '../labels';

const t = i18n.t.bind(i18n) as unknown as WebsiteTranslate;

describe('website labels', () => {
  it('maps website types and falls back to the raw value', () => {
    expect(websiteTypeLabel('static', t)).toBe('静态网站');
    expect(websiteTypeLabel('proxy', t)).toBe('反向代理');
    expect(websiteTypeLabel('deployment', t)).toBe('默认站点');
    expect(websiteTypeLabel('mystery', t)).toBe('mystery');
  });

  it('formats certificate dates in UTC', () => {
    expect(formatSslDate('2026-12-12T00:00:00.000Z')).toBe('2026-12-12');
    expect(formatSslDate('')).toBe('');
    expect(formatSslDate('nonsense')).toBe('');
  });
});
