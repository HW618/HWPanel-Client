import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import {
  buildCreateWebsiteBody,
  buildProxyRuleUpdateBody,
  normalizeDomain,
} from '../formValidation';
import {
  parseProxyRules,
  parseWebsiteDetail,
  parseWebsiteDomains,
  parseWebsiteSsl,
  parseWebsites,
} from './parse';
import type {
  ProxyRule,
  ProxyRuleUpdateInput,
  WebsiteCreateInput,
  WebsiteDetail,
  WebsiteDomain,
  WebsiteSsl,
  WebsiteSummary,
} from './types';

/**
 * Website API (contracts/api/website.md). R2 opens exactly three write
 * endpoints: create a proxy site, read its proxy rules, and edit one rule.
 * Every other write endpoint is absent from this module by design.
 */
export const websiteKeys = {
  detail: (serverId: string, id: number) => [serverId, 'websites', 'detail', id] as const,
  domains: (serverId: string, id: number) => [serverId, 'websites', 'domains', id] as const,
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
