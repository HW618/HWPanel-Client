import type { PanelSession } from '@/core/auth/PanelSession';

import {
  CRON_RECORD_WINDOW_MS,
  createCronTask,
  createRecentRecordWindow,
  deleteCronTask,
  fetchCronAlertChannels,
  fetchCronAppOptions,
  fetchCronBackupOptions,
  fetchCronDatabaseOptions,
  fetchCronTaskDetail,
  fetchCronUsers,
  fetchCronWebsiteOptions,
  fetchCronRecordLog,
  fetchCronRecords,
  fetchCronTasks,
  fetchNextRuns,
  runCronTask,
  setCronEnabled,
  stopCronRecord,
  updateCronTask,
} from '../cron';
import type { CronTaskDraft } from '../types';

function sessionMock(responder: (path: string) => unknown) {
  return {
    request: jest.fn(async (request: { path: string }) => responder(request.path)),
  } as unknown as PanelSession & { request: jest.Mock };
}

const ok = (data: unknown) => ({ data, ok: true as const });

function draft(overrides: Partial<CronTaskDraft> = {}): CronTaskDraft {
  return {
    alertCount: 6,
    alertMethods: ['2', '4'],
    alertTitle: 'Backup failed',
    alertTriggerMode: 'both',
    appID: '',
    command: 'sh',
    containerName: '',
    dbName: '',
    dbType: 'mysql',
    downloadAccountID: 0,
    executor: 'bash',
    ignoreErr: true,
    isDir: true,
    name: 'nightly-backup',
    retainCopies: 9,
    retryTimes: 2,
    scopes: ['website'],
    script: 'printf ok',
    scriptID: 0,
    scriptMode: 'input',
    snapshotIgnoreAppIDs: [3],
    snapshotWithImage: false,
    sourceAccountIDs: '1',
    sourceDir: '',
    spec: '0 3 * * *',
    timeout: 900,
    type: 'shell',
    urlItems: [],
    user: 'deploy',
    website: '',
    ...overrides,
  };
}

describe('cron API', () => {
  it('searches tasks with the verified paging body', async () => {
    const session = sessionMock(() => ok({ items: [], total: 0 }));

    expect(await fetchCronTasks(session, 'night')).toEqual([]);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          groupIDs: [],
          info: 'night',
          order: 'descending',
          orderBy: 'createdAt',
          page: 1,
          pageSize: 100,
        },
        method: 'POST',
        path: '/cronjobs/search',
      }),
    );
  });

  it('toggles status, runs, stops and deletes', async () => {
    const session = sessionMock(() => ok(null));

    await setCronEnabled(session, 3, false);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { id: 3, status: 'Disable' },
        path: '/cronjobs/status',
      }),
    );

    await setCronEnabled(session, 3, true);
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { id: 3, status: 'Enable' }, path: '/cronjobs/status' }),
    );

    await runCronTask(session, 3);
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { id: 3 }, path: '/cronjobs/handle' }),
    );

    await stopCronRecord(session, 44);
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { id: 44 }, path: '/cronjobs/stop' }),
    );

    await deleteCronTask(session, 3);
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { cleanData: false, cleanRemoteData: false, ids: [3] },
        path: '/cronjobs/del',
      }),
    );
  });

  it('reads records within the requested window', async () => {
    const session = sessionMock(() => ok({ items: [], total: 0 }));
    const range = { endTime: '2026-11-30T12:00:00.000Z', startTime: '2026-11-23T12:00:00.000Z' };

    expect(await fetchCronRecords(session, 3, range)).toEqual([]);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { cronjobID: 3, page: 1, pageSize: 50, status: '', ...range },
        path: '/cronjobs/search/records',
      }),
    );
  });

  it('builds a fresh 7-day window at request time when omitted', async () => {
    jest.useFakeTimers();
    try {
      const t0 = new Date('2026-11-30T12:00:00.000Z');
      jest.setSystemTime(t0);
      expect(createRecentRecordWindow()).toEqual({
        endTime: '2026-11-30T12:00:00.000Z',
        startTime: new Date(t0.getTime() - CRON_RECORD_WINDOW_MS).toISOString(),
      });

      const session = sessionMock(() => ok({ items: [], total: 0 }));
      await fetchCronRecords(session, 3);

      const t1 = new Date('2026-11-30T12:05:00.000Z');
      jest.setSystemTime(t1);
      await fetchCronRecords(session, 3);

      expect(session.request).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          body: expect.objectContaining({
            endTime: '2026-11-30T12:00:00.000Z',
            startTime: '2026-11-23T12:00:00.000Z',
          }),
        }),
      );
      expect(session.request).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          body: expect.objectContaining({
            endTime: '2026-11-30T12:05:00.000Z',
            startTime: '2026-11-23T12:05:00.000Z',
          }),
        }),
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('returns the record log text', async () => {
    const session = sessionMock(() => ok('line one\nline two'));

    await expect(fetchCronRecordLog(session, 8)).resolves.toBe('line one\nline two');
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({ body: { id: 8 }, path: '/cronjobs/records/log' }),
    );
  });

  it('returns an empty log for a non-string payload', async () => {
    const session = sessionMock(() => ok(null));

    await expect(fetchCronRecordLog(session, 9)).resolves.toBe('');
  });

  it('loads the next runs for a spec', async () => {
    const session = sessionMock(() => ok(['2026-11-30 03:00:00']));

    expect(await fetchNextRuns(session, '0 3 * * *')).toEqual(['2026-11-30 03:00:00']);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({ body: { spec: '0 3 * * *' }, path: '/cronjobs/next' }),
    );
  });

  it('creates and updates tasks with user, retry and alert settings', async () => {
    const session = sessionMock(() => ok(null));
    const value = draft();

    await createCronTask(session, value);
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          alertCount: 6,
          alertMethod: '2,4',
          alertTriggerMode: 'both',
          name: 'nightly-backup',
          retainCopies: 9,
          retryTimes: 2,
          snapshotRule: { ignoreAppIDs: [3], withImage: false },
          timeout: 900,
          user: 'deploy',
        }),
        method: 'POST',
        path: '/cronjobs',
      }),
    );

    await updateCronTask(session, draft({ id: 12, user: 'root' }));
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ id: 12, user: 'root' }),
        path: '/cronjobs/update',
      }),
    );
  });

  it('loads edit details, host or container users, and alert channels', async () => {
    const session = sessionMock((path) => {
      if (path === '/cronjobs/load/info') {
        return ok({
          alertCount: 3,
          alertMethod: '2,4',
          alertTriggerMode: 'failed',
          id: 12,
          name: 'nightly',
          script: 'printf ok',
          scriptMode: 'input',
          spec: '0 3 * * *',
          type: 'shell',
          user: 'deploy',
        });
      }
      if (path === '/toolbox/device/users') {
        return ok(['root', 'deploy']);
      }
      if (path === '/containers/users') {
        return ok(['www-data']);
      }
      if (path === '/backups/options') {
        return ok([{ id: 1, name: 'Local', type: 'LOCAL' }]);
      }
      return ok([
        { id: 2, name: 'Ops mail', type: 'email' },
        { id: 4, name: 'Webhook', type: 'custom' },
      ]);
    });

    await expect(fetchCronTaskDetail(session, 12)).resolves.toMatchObject({
      alertMethods: ['2', '4'],
      id: 12,
      retryTimes: 0,
      user: 'deploy',
    });
    await expect(fetchCronUsers(session)).resolves.toEqual(['root', 'deploy']);
    await expect(fetchCronUsers(session, 'nginx')).resolves.toEqual(['www-data']);
    await expect(fetchCronBackupOptions(session)).resolves.toEqual([
      { id: 1, name: 'Local', type: 'LOCAL' },
    ]);
    await expect(fetchCronAlertChannels(session)).resolves.toEqual([
      { id: 2, name: 'Ops mail', type: 'email' },
      { id: 4, name: 'Webhook', type: 'custom' },
    ]);
  });

  it('loads website, app and database options from the official endpoints', async () => {
    const session = sessionMock((path) => {
      if (path === '/websites/options') {
        return ok([{ alias: 'shop', id: 3, primaryDomain: 'shop.example.com' }]);
      }
      if (path === '/apps/installed/list') {
        return ok([{ id: 7, key: 'wordpress', name: 'WordPress' }]);
      }
      if (path === '/databases/db/item/mysql') {
        return ok([{ database: 'mysql', from: 'local', id: 9, name: 'production' }]);
      }
      return ok([]);
    });

    await expect(fetchCronWebsiteOptions(session)).resolves.toEqual([
      { id: '3', label: 'shop.example.com', meta: 'shop' },
    ]);
    expect(session.request).toHaveBeenLastCalledWith({
      body: {},
      method: 'POST',
      path: '/websites/options',
    });

    await expect(fetchCronAppOptions(session)).resolves.toEqual([
      { id: '7', label: 'WordPress', meta: 'wordpress' },
    ]);
    expect(session.request).toHaveBeenLastCalledWith({
      method: 'GET',
      path: '/apps/installed/list',
    });

    await expect(fetchCronDatabaseOptions(session, 'mysql')).resolves.toEqual([
      { id: '9', label: 'production', meta: 'local' },
    ]);
    expect(session.request).toHaveBeenLastCalledWith({
      method: 'GET',
      path: '/databases/db/item/mysql',
    });
  });
});
