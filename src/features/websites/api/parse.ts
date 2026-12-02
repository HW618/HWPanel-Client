import type {
  AcmeAccount,
  CertificateSummary,
  HttpsConfig,
  ProxyRule,
  WebsiteDetail,
  WebsiteDomain,
  WebsiteDomainEntry,
  WebsiteSsl,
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

export function parseWebsiteDomainEntries(payload: unknown): WebsiteDomainEntry[] {
  return Array.isArray(payload)
    ? payload.map((raw) => {
        const item = recordOf(raw);
        return {
          domain: textOf(item.domain),
          id: numOf(item.id),
          port: numOf(item.port),
          ssl: item.ssl === true,
        };
      })
    : [];
}

function domainsOf(value: unknown): string[] {
  return textOf(value)
    .split(/[\s,]+/)
    .map((domain) => domain.trim().toLowerCase())
    .filter((domain) => domain.length > 0);
}

/**
 * Certificate rows from `/websites/ssl/search` and `/websites/ssl/:id`.
 * The panel also returns `pem`/`privateKey`; this whitelist deliberately drops
 * them so key material never reaches the UI, logs or query cache.
 */
export function parseCertificate(payload: unknown, now = Date.now()): CertificateSummary {
  const item = recordOf(payload);
  const expireDate = textOf(item.expireDate);
  return {
    autoRenew: item.autoRenew === true,
    daysLeft: daysUntil(expireDate, now),
    description: textOf(item.description),
    domains: domainsOf(item.domains),
    expireDate,
    id: numOf(item.id),
    message: textOf(item.message),
    organization: textOf(item.organization),
    primaryDomain: textOf(item.primaryDomain),
    provider: textOf(item.provider),
    startDate: textOf(item.startDate),
    status: textOf(item.status),
    type: textOf(item.type),
  };
}

export function parseCertificates(payload: unknown, now = Date.now()): CertificateSummary[] {
  return itemsOf(payload).map((item) => parseCertificate(item, now));
}

/**
 * ACME accounts for the HTTP-01 apply form. Only the fields the form needs;
 * private key / EAB material never leaves the panel response parser.
 */
export function parseAcmeAccounts(payload: unknown): AcmeAccount[] {
  return itemsOf(payload)
    .map((raw) => {
      const item = recordOf(raw);
      return {
        id: numOf(item.id),
        keyType: textOf(item.keyType),
        type: textOf(item.type),
      };
    })
    .filter((account) => account.id > 0);
}

/** `POST /websites/ssl` echoes the created row; only the id is used. */
export function parseCreatedCertificateId(payload: unknown): number {
  return numOf(recordOf(payload).id);
}

export function parseHttpsConfig(payload: unknown, now = Date.now()): HttpsConfig {
  const item = recordOf(payload);
  const ssl = recordOf(item.SSL);
  const certificateId = numOf(ssl.id);
  return {
    certificate: certificateId > 0 ? parseCertificate(ssl, now) : null,
    certificateId,
    enable: item.enable === true,
    httpConfig: textOf(item.httpConfig),
    httpsPort: textOf(item.httpsPort),
  };
}

function boolOf(value: unknown): boolean {
  return value === true;
}

/** Parses `POST /websites/proxies`; the panel sends `null` for static sites. */
export function parseProxyRules(payload: unknown): ProxyRule[] {
  if (!Array.isArray(payload)) {
    return [];
  }
  return payload.map((raw) => {
    const item = recordOf(raw);
    const replaces = recordOf(item.replaces);
    return {
      cache: boolOf(item.cache),
      cacheTime: numOf(item.cacheTime),
      content: textOf(item.content),
      cors: boolOf(item.cors),
      enable: item.enable !== false,
      filePath: textOf(item.filePath),
      match: textOf(item.match),
      modifier: textOf(item.modifier),
      name: textOf(item.name),
      proxyHost: textOf(item.proxyHost),
      proxyPass: textOf(item.proxyPass),
      proxySSLName: textOf(item.proxySSLName),
      replaces:
        Object.keys(replaces).length > 0 ? (replaces as Record<string, string>) : null,
      sni: boolOf(item.sni),
      sslVerify: boolOf(item.sslVerify),
    };
  });
}
