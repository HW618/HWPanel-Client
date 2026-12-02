import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { randomUUID } from 'expo-crypto';

import {
  parseAcmeAccounts,
  parseWebsiteDetail,
  parseWebsiteDomains,
  parseWebsiteGroups,
  parseWebsiteProxies,
  parseWebsiteSsl,
  parseWebsiteSslList,
  parseWebsites,
} from './parse';
import type {
  AcmeAccount,
  WebsiteCertificateApplyInput,
  WebsiteCreateInput,
  WebsiteDetail,
  WebsiteDomain,
  WebsiteEditInput,
  WebsiteGroup,
  WebsiteProxyInput,
  WebsiteProxyRule,
  WebsiteSsl,
  WebsiteSslSummary,
  WebsiteSslUploadInput,
  WebsiteSummary,
} from './types';

export const websiteKeys = {
  acme: (serverId: string) => [serverId, 'websites', 'acme'] as const,
  detail: (serverId: string, id: number) => [serverId, 'websites', 'detail', id] as const,
  domains: (serverId: string, id: number) => [serverId, 'websites', 'domains', id] as const,
  list: (serverId: string) => [serverId, 'websites', 'list'] as const,
  proxies: (serverId: string, id: number) => [serverId, 'websites', 'proxies', id] as const,
  ssl: (serverId: string, id: number) => [serverId, 'websites', 'ssl', id] as const,
  groups: (serverId: string) => [serverId, 'websites', 'groups'] as const,
  sslList: (serverId: string) => [serverId, 'websites', 'ssl', 'list'] as const,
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

export async function fetchWebsiteGroups(session: PanelSession): Promise<WebsiteGroup[]> {
  return parseWebsiteGroups(
    await requestOrThrow(session, {
      body: { type: 'website' },
      method: 'POST',
      path: '/groups/search',
    }),
  );
}

export async function createWebsite(
  session: PanelSession,
  input: WebsiteCreateInput,
): Promise<void> {
  await requestOrThrow(session, {
    body: {
      IPV6: false,
      alias: input.alias,
      appID: 0,
      appInstallID: 0,
      appType: 'installed',
      createDb: false,
      domains: [{ domain: input.domain, port: input.port, ssl: false }],
      enableSSL: false,
      ftpPassword: '',
      ftpUser: '',
      parentWebsiteID: 0,
      port: input.port,
      proxy: input.proxy,
      proxyType: 'tcp',
      remark: input.remark,
      runtimeID: 0,
      siteDir: '',
      streamPorts: '',
      taskID: randomUUID(),
      templateOutputID: 0,
      type: input.type,
      webSiteGroupID: input.websiteGroupId,
      websiteSSLID: 0,
    },
    method: 'POST',
    path: '/websites',
    timeoutMs: 10 * 60 * 1000,
  });
}

export async function updateWebsite(session: PanelSession, input: WebsiteEditInput): Promise<void> {
  await requestOrThrow(session, {
    body: {
      IPV6: false,
      expireDate: '',
      favorite: input.favorite,
      id: input.id,
      primaryDomain: input.primaryDomain,
      remark: input.remark,
      webSiteGroupID: input.websiteGroupId,
    },
    method: 'POST',
    path: '/websites/update',
  });
}

export async function operateWebsite(
  session: PanelSession,
  id: number,
  operation: 'start' | 'stop',
): Promise<void> {
  await requestOrThrow(session, {
    body: { id, operate: operation },
    method: 'POST',
    path: '/websites/operate',
  });
}

export async function deleteWebsite(session: PanelSession, id: number): Promise<void> {
  await requestOrThrow(session, {
    body: {
      deleteApp: false,
      deleteBackup: false,
      deleteDB: false,
      forceDelete: false,
      id,
    },
    method: 'POST',
    path: '/websites/del',
  });
}

export async function fetchWebsiteSslList(session: PanelSession): Promise<WebsiteSslSummary[]> {
  return parseWebsiteSslList(
    await requestOrThrow(session, {
      body: {
        domain: '',
        order: 'descending',
        orderBy: 'updated_at',
        page: 1,
        pageSize: 100,
      },
      method: 'POST',
      path: '/websites/ssl/search',
      timeoutMs: 40_000,
    }),
  );
}

export async function updateWebsiteSslAutoRenew(
  session: PanelSession,
  certificate: WebsiteSslSummary,
  autoRenew: boolean,
): Promise<void> {
  await requestOrThrow(session, {
    body: {
      acmeAccountId: 0,
      apply: false,
      autoRenew,
      description: certificate.description,
      dir: '',
      disableCNAME: false,
      dnsAccountId: 0,
      execShell: false,
      id: certificate.id,
      keyType: certificate.keyType,
      nodes: '',
      otherDomains: certificate.domains.replace(/,/g, '\n'),
      primaryDomain: certificate.primaryDomain,
      provider: certificate.provider,
      pushDir: false,
      pushNode: false,
      shell: '',
      skipDNS: false,
    },
    method: 'POST',
    path: '/websites/ssl/update',
  });
}

export async function deleteWebsiteSsl(session: PanelSession, id: number): Promise<void> {
  await requestOrThrow(session, {
    body: { ids: [id] },
    method: 'POST',
    path: '/websites/ssl/del',
  });
}

export async function uploadWebsiteSsl(
  session: PanelSession,
  input: WebsiteSslUploadInput,
): Promise<void> {
  await requestOrThrow(session, {
    body: {
      certificate: input.certificate,
      certificatePath: '',
      description: input.description,
      nodes: '',
      privateKey: input.privateKey,
      privateKeyPath: '',
      pushNode: false,
      sslID: 0,
      type: 'paste',
    },
    method: 'POST',
    path: '/websites/ssl/upload',
  });
}

/** ACME accounts are created in the panel; the mobile page only reuses them. */
export async function fetchAcmeAccounts(session: PanelSession): Promise<AcmeAccount[]> {
  return parseAcmeAccounts(
    await requestOrThrow(session, {
      body: { page: 1, pageSize: 100 },
      method: 'POST',
      path: '/websites/acme/search',
      timeoutMs: 40_000,
    }),
  );
}

/**
 * Creates an HTTP-01 certificate record. The panel applies it asynchronously,
 * so callers must treat success as "request accepted", not "issued".
 */
export async function applyWebsiteSsl(
  session: PanelSession,
  input: WebsiteCertificateApplyInput,
): Promise<void> {
  await requestOrThrow(session, {
    body: {
      acmeAccountId: input.acmeAccountId,
      apply: true,
      autoRenew: input.autoRenew,
      description: '',
      dir: '',
      disableCNAME: false,
      dnsAccountId: 0,
      execShell: false,
      isIP: false,
      keyType: input.keyType,
      nameserver1: '',
      nameserver2: '',
      nodes: '',
      otherDomains: input.otherDomains,
      primaryDomain: input.primaryDomain,
      provider: 'http',
      pushDir: false,
      pushNode: false,
      shell: '',
      skipDNS: false,
    },
    method: 'POST',
    path: '/websites/ssl',
    timeoutMs: 10 * 60 * 1000,
  });
}

export async function fetchWebsiteProxies(
  session: PanelSession,
  websiteId: number,
): Promise<WebsiteProxyRule[]> {
  return parseWebsiteProxies(
    await requestOrThrow(session, {
      body: { id: websiteId },
      method: 'POST',
      path: '/websites/proxies',
    }),
  );
}

function proxyBody(input: WebsiteProxyInput, operate: 'create' | 'edit'): unknown {
  return {
    allowCredentials: input.allowCredentials ?? false,
    allowHeaders: input.allowHeaders ?? '',
    allowMethods: input.allowMethods ?? '',
    allowOrigins: input.allowOrigins ?? '',
    cache: input.cache ?? false,
    cacheTime: input.cacheTime ?? 0,
    cacheUnit: input.cacheUnit ?? '',
    content: '',
    cors: input.cors ?? false,
    enable: input.enable,
    filePath: '',
    id: input.websiteId,
    match: input.match,
    modifier: input.modifier,
    name: input.name,
    operate,
    preflight: input.preflight ?? false,
    proxyHost: input.proxyHost,
    proxyPass: input.proxyPass,
    proxySSLName: input.proxySSLName ?? '',
    replaces: input.replaces ?? {},
    serverCacheTime: input.serverCacheTime ?? 0,
    serverCacheUnit: input.serverCacheUnit ?? '',
    sni: input.sni ?? input.proxyPass.startsWith('https://'),
    sslVerify: input.sslVerify ?? false,
  };
}

export async function createWebsiteProxy(
  session: PanelSession,
  input: WebsiteProxyInput,
): Promise<void> {
  await requestOrThrow(session, {
    body: proxyBody(input, 'create'),
    method: 'POST',
    path: '/websites/proxies/update',
  });
}

export async function updateWebsiteProxy(
  session: PanelSession,
  input: WebsiteProxyInput,
): Promise<void> {
  await requestOrThrow(session, {
    body: proxyBody(input, 'edit'),
    method: 'POST',
    path: '/websites/proxies/update',
  });
}

export async function setWebsiteProxyStatus(
  session: PanelSession,
  websiteId: number,
  name: string,
  enable: boolean,
): Promise<void> {
  await requestOrThrow(session, {
    body: { id: websiteId, name, status: enable ? 'enable' : 'disable' },
    method: 'POST',
    path: '/websites/proxies/status',
  });
}

export async function deleteWebsiteProxy(
  session: PanelSession,
  websiteId: number,
  name: string,
): Promise<void> {
  await requestOrThrow(session, {
    body: { id: websiteId, name },
    method: 'POST',
    path: '/websites/proxies/delete',
  });
}
