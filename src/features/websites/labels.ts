const TYPE_KEYS: Record<string, string> = {
  deployment: 'websites.types.deployment',
  proxy: 'websites.types.proxy',
  runtime: 'websites.types.runtime',
  static: 'websites.types.static',
  stream: 'websites.types.stream',
  subsite: 'websites.types.subsite',
};

export type WebsiteTranslate = (key: string) => string;

export function websiteTypeLabel(type: string, t: WebsiteTranslate): string {
  const key = TYPE_KEYS[type];
  return key == null ? type : t(key);
}

/** Panel envelope dates → `YYYY-MM-DD` in UTC (invalid or empty stays blank). */
export function formatSslDate(iso: string): string {
  if (iso.length === 0) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}
