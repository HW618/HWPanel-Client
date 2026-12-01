import type { PanelSession } from '@/core/auth/PanelSession';

import {
  checkAppName,
  fetchAppDetail,
  fetchAppTags,
  fetchAppVersions,
  fetchCatalog,
  fetchInstalledApps,
  fetchInstalledParams,
  fetchUpgradeVersions,
  installApp,
  operateApp,
} from '../apps';

function sessionMock(responder: (path: string, request: unknown) => unknown) {
  return {
    request: jest.fn(async (request: { path: string }) => responder(request.path, request)),
  } as unknown as PanelSession & { request: jest.Mock };
}

const ok = (data: unknown) => ({ data, ok: true as const });

describe('app store API', () => {
  it('loads tags and catalog pages', async () => {
    const session = sessionMock((path) =>
      path === '/apps/tags'
        ? ok([{ id: 1, key: 'Website', name: '' }])
        : ok({ items: [], total: 0 }),
    );

    expect(await fetchAppTags(session)).toEqual([{ key: 'Website', label: 'Website' }]);
    expect(await fetchCatalog(session, { name: 'redis', tags: ['Database'] })).toEqual([]);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { name: 'redis', page: 1, pageSize: 100, tags: ['Database'] },
        path: '/apps/search',
      }),
    );
  });

  it('loads versions and the dynamic detail', async () => {
    const session = sessionMock((path) =>
      path.startsWith('/apps/detail')
        ? ok({ params: { formFields: [] } })
        : ok({ versions: ['1.0'] }),
    );

    expect(await fetchAppVersions(session, 'openresty')).toEqual(['1.0']);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', path: '/apps/openresty' }),
    );

    const detail = await fetchAppDetail(session, 23, '1.0');
    expect(detail.formFields).toEqual([]);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', path: '/apps/detail/23/1.0/app' }),
    );
  });

  it('installs with a caller-provided taskID', async () => {
    const session = sessionMock(() => ok({ id: 9, taskID: 'task-1' }));

    const taskId = await installApp(session, {
      appDetailId: 183,
      name: 'openresty-demo',
      params: { PANEL_APP_PORT_HTTP: '80' },
      taskId: 'task-1',
    });

    expect(taskId).toBe('task-1');
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          appDetailId: 183,
          advanced: true,
          allowPort: false,
          dockerCompose: '',
          editCompose: false,
          name: 'openresty-demo',
          params: { PANEL_APP_PORT_HTTP: '80' },
          pullImage: true,
          restartPolicy: 'always',
          taskID: 'task-1',
          type: 'app',
        }),
        path: '/apps/install',
      }),
    );
  });

  it('loads installed rows and masked params', async () => {
    const session = sessionMock((path) =>
      path === '/apps/installed/search'
        ? ok({
            items: [{ appKey: 'redis', id: 1, name: 'redis-demo', status: 'Running' }],
            total: 1,
          })
        : ok({ params: [] }),
    );

    const rows = await fetchInstalledApps(session);
    expect(rows[0]?.name).toBe('redis-demo');

    expect(await fetchInstalledParams(session, 1)).toEqual([]);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', path: '/apps/installed/params/1' }),
    );
  });

  it('checks instance names and upgrade versions', async () => {
    const session = sessionMock((path, request) => {
      if (path === '/apps/installed/check') {
        return ok({ isExist: true });
      }
      return ok([{ detailId: 183, version: '1.31.9' }]);
    });

    expect(await checkAppName(session, 'redis', 'redis-demo')).toBe(true);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { key: 'redis', name: 'redis-demo' },
        path: '/apps/installed/check',
      }),
    );

    expect(await fetchUpgradeVersions(session, 1)).toEqual([{ detailId: 183, version: '1.31.9' }]);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { appInstallID: 1 },
        path: '/apps/installed/update/versions',
      }),
    );
  });

  it('runs installed operations with the generated taskID', async () => {
    const session = sessionMock(() => ok(null));

    await operateApp(session, {
      installId: 1,
      operate: 'upgrade',
      taskId: 'task-9',
      detailId: 183,
    });

    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          detailId: 183,
          installId: 1,
          operate: 'upgrade',
          taskID: 'task-9',
        }),
        path: '/apps/installed/op',
      }),
    );
  });
});
