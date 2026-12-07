// i18n-allow-cjk-file -- asserts the panel error message surfaces unchanged.
import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import {
  addWebsiteDomain,
  bindWebsiteCertificate,
  createCertificate,
  deleteWebsiteDomain,
  disableWebsiteHttps,
  fetchAcmeAccounts,
  fetchWebsiteDetail,
  fetchWebsiteDomains,
  fetchWebsiteSsl,
  fetchWebsites,
  operateWebsite,
  renewCertificate,
} from '../websites';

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

  it('sends the verified R3 request bodies', async () => {
    const session = sessionMock(() => ok(null));

    await operateWebsite(session, 4, 'stop');
    expect(session.request).toHaveBeenLastCalledWith({
      body: { id: 4, operate: 'stop' },
      method: 'POST',
      path: '/websites/operate',
    });

    await addWebsiteDomain(session, 4, ' WWW.Example.com ');
    expect(session.request).toHaveBeenLastCalledWith({
      body: {
        domains: [{ allowFirewall: false, domain: 'www.example.com', port: 80, ssl: false }],
        websiteID: 4,
      },
      method: 'POST',
      path: '/websites/domains',
    });

    await deleteWebsiteDomain(session, 5);
    expect(session.request).toHaveBeenLastCalledWith({
      body: { id: 5 },
      method: 'POST',
      path: '/websites/domains/del',
    });

    await bindWebsiteCertificate(session, 4, 2);
    expect(session.request).toHaveBeenLastCalledWith({
      body: {
        enable: true,
        httpConfig: 'HTTPToHTTPS',
        type: 'existed',
        websiteId: 4,
        websiteSSLId: 2,
      },
      method: 'POST',
      path: '/websites/4/https',
    });

    await disableWebsiteHttps(session, 4);
    expect(session.request).toHaveBeenLastCalledWith({
      body: { enable: false, httpConfig: 'HTTPToHTTPS', type: 'existed', websiteId: 4 },
      method: 'POST',
      path: '/websites/4/https',
    });

    await renewCertificate(session, 2);
    expect(session.request).toHaveBeenLastCalledWith({
      body: { ID: 2 },
      method: 'POST',
      path: '/websites/ssl/obtain',
    });
  });

  it('reads ACME accounts and creates an HTTP-01 certificate', async () => {
    const session = sessionMock((path) =>
      path === '/websites/ssl'
        ? ok({ id: 3, primaryDomain: 'example.com', provider: 'http' })
        : ok({ items: [{ id: 1, keyType: 'RSA2048', type: 'letsencrypt' }], total: 1 }),
    );

    expect(await fetchAcmeAccounts(session)).toEqual([
      { id: 1, keyType: 'RSA2048', type: 'letsencrypt' },
    ]);
    expect(session.request).toHaveBeenLastCalledWith({
      body: { page: 1, pageSize: 100 },
      method: 'POST',
      path: '/websites/acme/search',
    });

    await expect(
      createCertificate(session, {
        acmeAccountId: 1,
        autoRenew: true,
        keyType: 'RSA2048',
        primaryDomain: ' Example.COM ',
      }),
    ).resolves.toBe(3);
    expect(session.request).toHaveBeenLastCalledWith({
      body: {
        acmeAccountId: 1,
        autoRenew: true,
        keyType: 'RSA2048',
        primaryDomain: 'example.com',
        provider: 'http',
      },
      method: 'POST',
      path: '/websites/ssl',
    });
  });

  it('rejects a create response without a certificate id', async () => {
    const session = sessionMock(() => ok({ primaryDomain: 'example.com' }));

    await expect(
      createCertificate(session, {
        acmeAccountId: 1,
        autoRenew: true,
        keyType: 'RSA2048',
        primaryDomain: 'example.com',
      }),
    ).rejects.toBeInstanceOf(PanelRequestError);
  });
});
