import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import {
  buildCreateWebsiteBody,
  buildProxyRuleUpdateBody,
  normalizeDomain,
} from '../formValidation';
import {
  parseAcmeAccounts,
  parseCertificates,
  parseCertificate,
  parseCreatedCertificateId,
  parseHttpsConfig,
  parseProxyRules,
  parseWebsiteDetail,
  parseWebsiteDomainEntries,
  parseWebsiteDomains,
  parseWebsiteSsl,
  parseWebsites,
} from './parse';
import type {
  AcmeAccount,
  CertificateCreateInput,
  CertificateSummary,
  HttpsConfig,
  ProxyRule,
  ProxyRuleUpdateInput,
  WebsiteCreateInput,
  WebsiteDetail,
  WebsiteDomain,
  WebsiteDomainEntry,
  WebsiteSsl,
  WebsiteStatusOperation,
  WebsiteSummary,
} from './types';

/**
 * Website API (contracts/api/website.md). R2 opens exactly three write
 * endpoints: create a proxy site, read its proxy rules, and edit one rule.
 * Every other write endpoint is absent from this module by design.
 */
export const websiteKeys = {
  acmeAccounts: (serverId: string) => [serverId, 'websites', 'acme', 'list'] as const,
  certificates: (serverId: string) => [serverId, 'websites', 'certificates', 'list'] as const,
  certificate: (serverId: string, id: number) =>
    [serverId, 'websites', 'certificates', id] as const,
  detail: (serverId: string, id: number) => [serverId, 'websites', 'detail', id] as const,
  domains: (serverId: string, id: number) => [serverId, 'websites', 'domains', id] as const,
  domainEntries: (serverId: string, id: number) =>
    [serverId, 'websites', 'domain-entries', id] as const,
  https: (serverId: string, id: number) => [serverId, 'websites', 'https', id] as const,
  list: (serverId: string) => [serverId, 'websites', 'list'] as const,
  proxyRules: (serverId: string, id: number) => [serverId, 'websites', 'proxies', id] as const,
  ssl: (serverId: string, id: number) => [serverId, 'websites', 'ssl', id] as const,
};

async function requestOrThrow<T>(
  session: PanelSession,
  request: Parameters<PanelSession['request']>[0],
): Promise<T> {
  const outcome = await session.request<T>(request);
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return outcome.data;
}

export async function fetchWebsites(session: PanelSession): Promise<WebsiteSummary[]> {
  return parseWebsites(
    await requestOrThrow(session, {
      body: {
        name: '',
        order: 'ascending',
        orderBy: 'primary_domain',
        page: 1,
        pageSize: 100,
        type: '',
        websiteGroupId: 0,
      },
      method: 'POST',
      path: '/websites/search',
    }),
  );
}

export async function fetchWebsiteDetail(
  session: PanelSession,
  id: number,
): Promise<WebsiteDetail> {
  return parseWebsiteDetail(
    await requestOrThrow(session, { method: 'GET', path: `/websites/${id}` }),
  );
}

export async function fetchWebsiteDomains(
  session: PanelSession,
  id: number,
): Promise<WebsiteDomain[]> {
  return parseWebsiteDomains(
    await requestOrThrow(session, { method: 'GET', path: `/websites/domains/${id}` }),
  );
}

/** Only call when the site has a certificate; the panel errors otherwise. */
export async function fetchWebsiteSsl(session: PanelSession, id: number): Promise<WebsiteSsl> {
  return parseWebsiteSsl(
    await requestOrThrow(session, {
      method: 'GET',
      path: `/websites/ssl/website/${id}`,
    }),
  );
}

/** `null` data means the site has no proxy locations (e.g. static sites). */
export async function fetchProxyRules(session: PanelSession, id: number): Promise<ProxyRule[]> {
  return parseProxyRules(
    await requestOrThrow(session, {
      body: { id },
      method: 'POST',
      path: '/websites/proxies',
    }),
  );
}

/**
 * Default website group for new sites. `webSiteGroupID` is required, and the
 * panel's v2.5.1 create endpoint rejects 0. Groups are verified evidence.
 */
export async function fetchWebsiteGroupId(session: PanelSession): Promise<number> {
  const payload = await requestOrThrow<unknown>(session, {
    body: { type: 'website' },
    method: 'POST',
    path: '/groups/search',
  });
  if (Array.isArray(payload)) {
    const groups = payload
      .map((raw) => (typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}))
      .map((group) => ({
        id: typeof group.id === 'number' ? group.id : 0,
        isDefault: group.isDefault === true,
      }))
      .filter((group) => group.id > 0);
    const preferred = groups.find((group) => group.isDefault) ?? groups[0];
    if (preferred != null) {
      return preferred.id;
    }
  }
  throw new PanelRequestError({
    kind: 'business',
    message: 'Website group unavailable',
    retryable: true,
  });
}

/** Creates a proxy site. The panel returns no id, so callers re-read the list. */
export async function createWebsite(
  session: PanelSession,
  input: WebsiteCreateInput,
): Promise<void> {
  const websiteGroupID = await fetchWebsiteGroupId(session);
  await requestOrThrow(session, {
    body: buildCreateWebsiteBody(input, websiteGroupID),
    method: 'POST',
    path: '/websites',
  });
}

/** Reads the freshly created site so the caller can navigate to its detail. */
export async function findWebsiteIdByDomain(
  session: PanelSession,
  domain: string,
): Promise<number | null> {
  const wanted = normalizeDomain(domain);
  const sites = await fetchWebsites(session);
  return sites.find((site) => normalizeDomain(site.primaryDomain) === wanted)?.id ?? null;
}

/** Edits one existing proxy location; the caller must read back afterwards. */
export async function updateProxyRule(
  session: PanelSession,
  input: ProxyRuleUpdateInput,
): Promise<void> {
  await requestOrThrow(session, {
    body: buildProxyRuleUpdateBody(input),
    method: 'POST',
    path: '/websites/proxies/update',
  });
}

/** R3: domain rows with panel ids so one row can be deleted. */
export async function fetchWebsiteDomainEntries(
  session: PanelSession,
  id: number,
): Promise<WebsiteDomainEntry[]> {
  return parseWebsiteDomainEntries(
    await requestOrThrow(session, { method: 'GET', path: `/websites/domains/${id}` }),
  );
}

/** R3: append one HTTP domain (port 80, no certificate binding). */
export async function addWebsiteDomain(
  session: PanelSession,
  websiteId: number,
  domain: string,
): Promise<void> {
  await requestOrThrow(session, {
    body: {
      domains: [{ allowFirewall: false, domain: domain.trim().toLowerCase(), port: 80, ssl: false }],
      websiteID: websiteId,
    },
    method: 'POST',
    path: '/websites/domains',
  });
}

/** R3: delete one non-primary domain by its panel id. */
export async function deleteWebsiteDomain(
  session: PanelSession,
  domainId: number,
): Promise<void> {
  await requestOrThrow(session, {
    body: { id: domainId },
    method: 'POST',
    path: '/websites/domains/del',
  });
}

/** R3: enable/disable exactly one site; never reloads OpenResty globally. */
export async function operateWebsite(
  session: PanelSession,
  id: number,
  operation: WebsiteStatusOperation,
): Promise<void> {
  await requestOrThrow(session, {
    body: { id, operate: operation },
    method: 'POST',
    path: '/websites/operate',
  });
}

export async function fetchHttpsConfig(
  session: PanelSession,
  id: number,
): Promise<HttpsConfig> {
  return parseHttpsConfig(
    await requestOrThrow(session, { method: 'GET', path: `/websites/${id}/https` }),
  );
}

/** R3: bind an existing certificate and turn HTTPS on (80→443 redirect). */
export async function bindWebsiteCertificate(
  session: PanelSession,
  websiteId: number,
  certificateId: number,
): Promise<void> {
  await requestOrThrow(session, {
    body: {
      enable: true,
      httpConfig: 'HTTPToHTTPS',
      type: 'existed',
      websiteId,
      websiteSSLId: certificateId,
    },
    method: 'POST',
    path: `/websites/${websiteId}/https`,
  });
}

/** R3: turn HTTPS off for one site; the certificate itself is kept. */
export async function disableWebsiteHttps(
  session: PanelSession,
  websiteId: number,
): Promise<void> {
  await requestOrThrow(session, {
    body: {
      enable: false,
      httpConfig: 'HTTPToHTTPS',
      type: 'existed',
      websiteId,
    },
    method: 'POST',
    path: `/websites/${websiteId}/https`,
  });
}

/** R3: certificate center list. Key material is dropped by the parser. */
export async function fetchCertificates(session: PanelSession): Promise<CertificateSummary[]> {
  return parseCertificates(
    await requestOrThrow(session, {
      body: {
        domain: '',
        order: 'ascending',
        orderBy: 'expire_date',
        page: 1,
        pageSize: 100,
      },
      method: 'POST',
      path: '/websites/ssl/search',
    }),
  );
}

export async function fetchCertificate(
  session: PanelSession,
  id: number,
): Promise<CertificateSummary> {
  return parseCertificate(
    await requestOrThrow(session, { method: 'GET', path: `/websites/ssl/${id}` }),
  );
}

/**
 * R8: ACME accounts available for HTTP-01 issuance. The panel's create
 * endpoint rejects a certificate without one, so the apply form needs this
 * list before it can submit.
 */
export async function fetchAcmeAccounts(session: PanelSession): Promise<AcmeAccount[]> {
  return parseAcmeAccounts(
    await requestOrThrow(session, {
      body: { page: 1, pageSize: 100 },
      method: 'POST',
      path: '/websites/acme/search',
    }),
  );
}

/**
 * R8: create an HTTP-01 certificate record. The panel validates the ACME
 * account synchronously and then issues asynchronously in a goroutine; the
 * returned id is the certificate to poll. A 200 here is never "signed".
 */
export async function createCertificate(
  session: PanelSession,
  input: CertificateCreateInput,
): Promise<number> {
  const payload = await requestOrThrow(session, {
    body: {
      acmeAccountId: input.acmeAccountId,
      autoRenew: input.autoRenew,
      keyType: input.keyType.length > 0 ? input.keyType : 'RSA2048',
      primaryDomain: input.primaryDomain.trim().toLowerCase(),
      provider: 'http',
    },
    method: 'POST',
    path: '/websites/ssl',
  });
  const id = parseCreatedCertificateId(payload);
  if (id <= 0) {
    throw new PanelRequestError({
      kind: 'business',
      message: 'Certificate id missing from panel response',
      retryable: true,
    });
  }
  return id;
}

/**
 * R3: ask the panel to (re)issue a certificate. A 200 only means the request
 * was accepted; the caller must poll the same certificate for the outcome.
 */
export async function renewCertificate(
  session: PanelSession,
  certificateId: number,
): Promise<void> {
  await requestOrThrow(session, {
    body: { ID: certificateId },
    method: 'POST',
    path: '/websites/ssl/obtain',
  });
}
