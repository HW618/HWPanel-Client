import type { PanelSession } from '@/core/auth/PanelSession';

import {
  fetchLoginLogs,
  fetchOperationLogs,
  fetchSiteLogPage,
  fetchSshLoginLogs,
  fetchSystemLogPage,
  fetchSystemLogServices,
  fetchSystemLogStatus,
} from '../logs';

function sessionMock(responder: (request: { path: string }) => unknown) {
  return {
    request: jest.fn(async (request: { path: string }) => responder(request)),
  } as unknown as PanelSession & { request: jest.Mock };
}

const ok = (data: unknown) => ({ data, ok: true as const });

describe('logs API', () => {
  it('sends the verified paged request bodies', async () => {
    const session = sessionMock(() => ok({ items: [], total: 0 }));

    await fetchOperationLogs(session, 2, 50);
    expect(session.request).toHaveBeenLastCalledWith({
      body: { page: 2, pageSize: 50 },
      method: 'POST',
      path: '/core/logs/operation',
    });

    await fetchLoginLogs(session, 3, 100);
    expect(session.request).toHaveBeenLastCalledWith({
      body: { page: 3, pageSize: 100 },
      method: 'POST',
      path: '/core/logs/login',
    });

    await fetchSshLoginLogs(session, { page: 1, pageSize: 20, status: 'Failed' });
    expect(session.request).toHaveBeenLastCalledWith({
      body: { Status: 'Failed', page: 1, pageSize: 20 },
      method: 'POST',
      path: '/hosts/ssh/log',
    });
  });

  it('reads the system status, services and a bounded cursor page', async () => {
    const session = sessionMock((request) => {
      if (request.path === '/logs/system/status') {
        return ok({ message: '', source: 'journalctl', version: '255' });
      }
      if (request.path === '/logs/system/services') {
        return ok(['docker.service']);
      }
      return ok({ hasMore: true, items: [], nextCursor: 'next', source: 'journalctl' });
    });

    expect((await fetchSystemLogStatus(session)).source).toBe('journalctl');
    expect(await fetchSystemLogServices(session)).toEqual(['docker.service']);

    await fetchSystemLogPage(session, { cursor: 'prev', pageSize: 200, service: 'docker' });
    expect(session.request).toHaveBeenLastCalledWith({
      body: { cursor: 'prev', pageSize: 200, service: 'docker' },
      method: 'POST',
      path: '/logs/system/read',
    });

    await fetchSystemLogPage(session, { pageSize: 50 });
    expect(session.request).toHaveBeenLastCalledWith({
      body: { pageSize: 50 },
      method: 'POST',
      path: '/logs/system/read',
    });
  });

  it('sends website log pages with the panel enum', async () => {
    const session = sessionMock(() =>
      ok({ content: '', enable: true, end: true, path: '/log/error.log' }),
    );

    await fetchSiteLogPage(session, { logType: 'error.log', page: 2, pageSize: 500, siteId: 4 });
    expect(session.request).toHaveBeenLastCalledWith({
      body: { id: 4, logType: 'error.log', page: 2, pageSize: 500 },
      method: 'POST',
      path: '/websites/log/search',
    });
  });
});
