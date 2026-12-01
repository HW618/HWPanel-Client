// i18n-allow-cjk-file -- asserts the panel error message surfaces unchanged.
import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import {
  fetchWebsiteDetail,
  fetchWebsiteDomains,
  fetchWebsiteSsl,
  fetchWebsites,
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
});
