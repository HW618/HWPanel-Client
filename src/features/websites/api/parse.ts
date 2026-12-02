import type {
  AcmeAccount,
  WebsiteDetail,
  WebsiteDomain,
  WebsiteGroup,
  WebsiteProxyRule,
  WebsiteSsl,
  WebsiteSslSummary,
  WebsiteSummary,
} from './types';

type UnknownRecord = Record<string, unknown>;

const DAY_MS = 24 * 60 * 60 * 1000;

function recordOf(value: unknown): UnknownRecord {
  return typeof value === 'object' && value !== null ? (value as UnknownRecord) : {};
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function numOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function itemsOf(payload: unknown): unknown[] {
  const items = recordOf(payload).items;
  return Array.isArray(items) ? items : [];
}

function boolOf(value: unknown): boolean {
  return value === true;
}

function stringRecordOf(value: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (typeof value === 'object' && value !== null) {
    for (const [key, entry] of Object.entries(value)) {
      if (typeof entry === 'string') {
        result[key] = entry;
      }
    }
  }
  return result;
}

/**
 * Days until an ISO timestamp. The panel sends `0001-01-01` when no
 * certificate exists, which must read as "no HTTPS" rather than expired.
 */
export function daysUntil(iso: string, now = Date.now()): number | null {
  if (iso.length === 0) {
    return null;
  }
  const time = Date.parse(iso);
  if (Number.isNaN(time)) {
    return null;
  }
  const year = new Date(time).getUTCFullYear();
  if (year < 2000) {
    return null;
  }
  return Math.ceil((time - now) / DAY_MS);
}

export function parseWebsites(payload: unknown, now = Date.now()): WebsiteSummary[] {
  return itemsOf(payload).map((raw) => {
    const item = recordOf(raw);
    return {
      alias: textOf(item.alias),
      appName: textOf(item.appName),
      favorite: boolOf(item.favorite),
      id: numOf(item.id),
      primaryDomain: textOf(item.primaryDomain),
      remark: textOf(item.remark),
      runtimeName: textOf(item.runtimeName),
      runtimeType: textOf(item.runtimeType),
      sitePath: textOf(item.sitePath),
      sslDaysLeft: daysUntil(textOf(item.sslExpireDate), now),
      sslExpireDate: textOf(item.sslExpireDate),
      status: textOf(item.status),
      type: textOf(item.type),
    };
  });
}

export function parseWebsiteDetail(payload: unknown): WebsiteDetail {
  const item = recordOf(payload);
  return {
    alias: textOf(item.alias),
    appName: textOf(item.appName),
    favorite: boolOf(item.favorite),
    id: numOf(item.id),
    primaryDomain: textOf(item.primaryDomain),
    protocol: textOf(item.protocol),
    proxy: textOf(item.proxy),
    proxyType: textOf(item.proxyType),
    remark: textOf(item.remark),
    runtimeName: textOf(item.runtimeName),
    runtimeType: textOf(item.runtimeType),
    siteDir: textOf(item.siteDir),
    sitePath: textOf(item.sitePath),
    status: textOf(item.status),
    type: textOf(item.type),
    websiteGroupId: numOf(item.webSiteGroupId ?? item.webSiteGroupID),
  };
}

export function parseWebsiteDomains(payload: unknown): WebsiteDomain[] {
  return Array.isArray(payload)
    ? payload.map((raw) => {
        const item = recordOf(raw);
        return {
          domain: textOf(item.domain),
          port: numOf(item.port),
          ssl: item.ssl === true,
        };
      })
    : [];
}

export function parseWebsiteSsl(payload: unknown, now = Date.now()): WebsiteSsl {
  const item = recordOf(payload);
  const expireDate = textOf(item.expireDate);
  return {
    daysLeft: daysUntil(expireDate, now),
    expireDate,
    provider: textOf(item.provider),
    startDate: textOf(item.startDate),
    status: textOf(item.status),
  };
}

export function parseWebsiteGroups(payload: unknown): WebsiteGroup[] {
  return Array.isArray(payload)
    ? payload.flatMap((raw) => {
        const item = recordOf(raw);
        const id = numOf(item.id);
        const name = textOf(item.name);
        return id > 0 && name.length > 0 ? [{ id, isDefault: boolOf(item.isDefault), name }] : [];
      })
    : [];
}

export function parseWebsiteSslList(payload: unknown, now = Date.now()): WebsiteSslSummary[] {
  return itemsOf(payload).flatMap((raw) => {
    const item = recordOf(raw);
    const id = numOf(item.id);
    const primaryDomain = textOf(item.primaryDomain);
    if (id <= 0 || primaryDomain.length === 0) {
      return [];
    }
    const expireDate = textOf(item.expireDate);
    return [
      {
        autoRenew: boolOf(item.autoRenew),
        daysLeft: daysUntil(expireDate, now),
        description: textOf(item.description),
        domains: textOf(item.domains),
        expireDate,
        id,
        keyType: textOf(item.keyType),
        primaryDomain,
        provider: textOf(item.provider),
        startDate: textOf(item.startDate),
        status: textOf(item.status),
      },
    ];
  });
}

export function parseAcmeAccounts(payload: unknown): AcmeAccount[] {
  return itemsOf(payload).flatMap((raw) => {
    const item = recordOf(raw);
    const id = numOf(item.id);
    if (id <= 0) {
      return [];
    }
    return [
      {
        email: textOf(item.email),
        id,
        keyType: textOf(item.keyType),
        type: textOf(item.type),
      },
    ];
  });
}

/** `POST /websites/proxies` returns the panel's parsed proxy files as an array. */
export function parseWebsiteProxies(payload: unknown): WebsiteProxyRule[] {
  return Array.isArray(payload)
    ? payload.flatMap((raw) => {
        const item = recordOf(raw);
        const name = textOf(item.name);
        if (name.length === 0) {
          return [];
        }
        return [
          {
            allowCredentials: boolOf(item.allowCredentials),
            allowHeaders: textOf(item.allowHeaders),
            allowMethods: textOf(item.allowMethods),
            allowOrigins: textOf(item.allowOrigins),
            cache: boolOf(item.cache),
            cacheTime: numOf(item.cacheTime),
            cacheUnit: textOf(item.cacheUnit),
            cors: boolOf(item.cors),
            enable: boolOf(item.enable),
            id: numOf(item.id),
            match: textOf(item.match),
            modifier: textOf(item.modifier),
            name,
            preflight: boolOf(item.preflight),
            proxyHost: textOf(item.proxyHost),
            proxyPass: textOf(item.proxyPass),
            proxySSLName: textOf(item.proxySSLName),
            replaces: stringRecordOf(item.replaces),
            serverCacheTime: numOf(item.serverCacheTime),
            serverCacheUnit: textOf(item.serverCacheUnit),
            sni: boolOf(item.sni),
            sslVerify: boolOf(item.sslVerify),
          },
        ];
      })
    : [];
}
