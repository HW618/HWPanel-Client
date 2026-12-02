// i18n-allow-cjk-file -- asserts the panel error message surfaces unchanged.
import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import {
  applyWebsiteSsl,
  createWebsite,
  createWebsiteProxy,
  deleteWebsiteProxy,
  fetchAcmeAccounts,
  fetchWebsiteDetail,
  fetchWebsiteDomains,
  fetchWebsiteProxies,
  fetchWebsiteSsl,
  fetchWebsites,
  setWebsiteProxyStatus,
  updateWebsite,
  updateWebsiteProxy,
  uploadWebsiteSsl,
} from '../websites';

jest.mock('expo-crypto', () => ({
  randomUUID: () => 'task-uuid',
}));

function sessionMock(responder: (path: string) => unknown) {
  return {
    request: jest.fn(async (request: { path: string }) => responder(request.path)),
  } as unknown as PanelSession & { request: jest.Mock };
}

const ok = (data: unknown) => ({ data, ok: true as const });

describe('website API', () => {
  it('searches the read-only website list', async () => {
    const session = sessionMock(() => ok({ items: [], total: 0 }));

    expect(await fetchWebsites(session)).toEqual([]);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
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
  });

  it('reads detail, domains and certificate by id', async () => {
    const session = sessionMock((path) => {
      if (path === '/websites/4') {
        return ok({ id: 4, primaryDomain: 'blog.example.com', type: 'static' });
      }
      if (path === '/websites/domains/4') {
        return ok([{ domain: 'blog.example.com', port: 80, ssl: false }]);
      }
      return ok({ expireDate: '2026-12-10T00:00:00.000Z', provider: 'Acme' });
    });

    expect((await fetchWebsiteDetail(session, 4)).primaryDomain).toBe('blog.example.com');
    expect(await fetchWebsiteDomains(session, 4)).toEqual([
      { domain: 'blog.example.com', port: 80, ssl: false },
    ]);
    expect((await fetchWebsiteSsl(session, 4)).provider).toBe('Acme');
    expect(session.request).toHaveBeenCalledWith({
      method: 'GET',
      path: '/websites/ssl/website/4',
    });
  });

  it('throws the panel error when a request fails', async () => {
    const session = {
      request: jest.fn(async () => ({
        error: { kind: 'business' as const, message: '证书不存在', retryable: false },
        ok: false as const,
      })),
    } as unknown as PanelSession;

    await expect(fetchWebsiteSsl(session, 9)).rejects.toBeInstanceOf(PanelRequestError);
  });

  it('creates a website with the official task and app fields', async () => {
    const session = sessionMock(() => ok(null));

    await createWebsite(session, {
      alias: 'blog',
      domain: 'blog.example.com',
      port: 80,
      proxy: '',
      remark: '',
      type: 'static',
      websiteGroupId: 2,
    });

    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          appType: 'installed',
          domains: [{ domain: 'blog.example.com', port: 80, ssl: false }],
          taskID: 'task-uuid',
          type: 'static',
          webSiteGroupID: 2,
        }),
        method: 'POST',
        path: '/websites',
      }),
    );
  });

  it('preserves favorite state when updating a website', async () => {
    const session = sessionMock(() => ok(null));

    await updateWebsite(session, {
      favorite: true,
      id: 4,
      primaryDomain: 'blog.example.com',
      remark: '',
      websiteGroupId: 2,
    });

    expect(session.request).toHaveBeenCalledWith({
      body: expect.objectContaining({
        favorite: true,
        id: 4,
        webSiteGroupID: 2,
      }),
      method: 'POST',
      path: '/websites/update',
    });
  });

  it('uploads pasted certificate data without an unsupported domain field', async () => {
    const session = sessionMock(() => ok(null));

    await uploadWebsiteSsl(session, {
      certificate: '-----BEGIN CERTIFICATE-----\nbody',
      description: 'ops',
      privateKey: '-----BEGIN PRIVATE KEY-----\nbody',
    });

    expect(session.request).toHaveBeenCalledWith({
      body: {
        certificate: '-----BEGIN CERTIFICATE-----\nbody',
        certificatePath: '',
        description: 'ops',
        nodes: '',
        privateKey: '-----BEGIN PRIVATE KEY-----\nbody',
        privateKeyPath: '',
        pushNode: false,
        sslID: 0,
        type: 'paste',
      },
      method: 'POST',
      path: '/websites/ssl/upload',
    });
  });

  it('reads ACME accounts and submits an HTTP-01 certificate request', async () => {
    const session = sessionMock((path) =>
      path === '/websites/acme/search'
        ? ok({
            items: [{ email: 'ops@example.com', id: 7, keyType: 'EC256', type: 'letsencrypt' }],
          })
        : ok(null),
    );

    expect(await fetchAcmeAccounts(session)).toEqual([
      { email: 'ops@example.com', id: 7, keyType: 'EC256', type: 'letsencrypt' },
    ]);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { page: 1, pageSize: 100 },
        method: 'POST',
        path: '/websites/acme/search',
      }),
    );

    await applyWebsiteSsl(session, {
      acmeAccountId: 7,
      autoRenew: true,
      keyType: 'EC256',
      otherDomains: 'www.example.com',
      primaryDomain: 'example.com',
    });
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          acmeAccountId: 7,
          autoRenew: true,
          keyType: 'EC256',
          otherDomains: 'www.example.com',
          primaryDomain: 'example.com',
          provider: 'http',
        }),
        method: 'POST',
        path: '/websites/ssl',
      }),
    );
  });

  it('lists and mutates reverse proxy rules through official endpoints', async () => {
    const session = sessionMock((path) =>
      path === '/websites/proxies'
        ? ok([
            {
              enable: true,
              id: 4,
              match: '/api',
              modifier: '',
              name: 'api',
              proxyHost: '$host',
              proxyPass: 'http://127.0.0.1:8080',
            },
          ])
        : ok(null),
    );

    expect(await fetchWebsiteProxies(session, 4)).toEqual([
      {
        allowCredentials: false,
        allowHeaders: '',
        allowMethods: '',
        allowOrigins: '',
        cache: false,
        cacheTime: 0,
        cacheUnit: '',
        cors: false,
        enable: true,
        id: 4,
        match: '/api',
        modifier: '',
        name: 'api',
        preflight: false,
        proxyHost: '$host',
        proxyPass: 'http://127.0.0.1:8080',
        proxySSLName: '',
        replaces: {},
        serverCacheTime: 0,
        serverCacheUnit: '',
        sni: false,
        sslVerify: false,
      },
    ]);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({ body: { id: 4 }, method: 'POST', path: '/websites/proxies' }),
    );

    const input = {
      enable: true,
      match: '/api',
      modifier: '',
      name: 'api',
      proxyHost: '$host',
      proxyPass: 'https://127.0.0.1:8443',
      websiteId: 4,
    };
    await createWebsiteProxy(session, input);
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          id: 4,
          match: '/api',
          name: 'api',
          operate: 'create',
          proxyPass: 'https://127.0.0.1:8443',
          sni: true,
        }),
        path: '/websites/proxies/update',
      }),
    );

    await updateWebsiteProxy(session, {
      ...input,
      cache: true,
      cacheTime: 30,
      cors: true,
      allowOrigins: '*',
    });
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          allowOrigins: '*',
          cache: true,
          cacheTime: 30,
          cors: true,
          operate: 'edit',
        }),
        path: '/websites/proxies/update',
      }),
    );

    await setWebsiteProxyStatus(session, 4, 'api', false);
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { id: 4, name: 'api', status: 'disable' },
        path: '/websites/proxies/status',
      }),
    );

    await deleteWebsiteProxy(session, 4, 'api');
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { id: 4, name: 'api' },
        path: '/websites/proxies/delete',
      }),
    );
  });
});
