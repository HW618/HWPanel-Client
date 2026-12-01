import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import { parseWebsiteDetail, parseWebsiteDomains, parseWebsiteSsl, parseWebsites } from './parse';
import type { WebsiteDetail, WebsiteDomain, WebsiteSsl, WebsiteSummary } from './types';

/**
 * Read-only website API (contracts/api/website.md §1). Write endpoints are
 * intentionally absent from this module — the MVP cannot call them.
 */
export const websiteKeys = {
  detail: (serverId: string, id: number) => [serverId, 'websites', 'detail', id] as const,
  domains: (serverId: string, id: number) => [serverId, 'websites', 'domains', id] as const,
  list: (serverId: string) => [serverId, 'websites', 'list'] as const,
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
