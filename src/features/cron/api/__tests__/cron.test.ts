import type { PanelSession } from '@/core/auth/PanelSession';

import {
  CRON_RECORD_WINDOW_MS,
  createCronTask,
  createRecentRecordWindow,
  deleteCronTask,
  fetchCronRecordLog,
  fetchCronRecords,
  fetchCronTaskDetail,
  fetchCronTasks,
  fetchNextRuns,
  runCronTask,
  setCronEnabled,
  stopCronRecord,
  updateCronTask,
} from '../cron';

function sessionMock(responder: (path: string) => unknown) {
  return {
    request: jest.fn(async (request: { path: string }) => responder(request.path)),
  } as unknown as PanelSession & { request: jest.Mock };
}

const ok = (data: unknown) => ({ data, ok: true as const });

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

  it('loads the full detail and replays it on update', async () => {
    const session = sessionMock(() =>
      ok({ id: 7, name: 'health', spec: '*/15 * * * *', type: 'curl', url: 'http://127.0.0.1' }),
    );

    const detail = await fetchCronTaskDetail(session, 7);
    expect(detail).toMatchObject({ id: 7, spec: '*/15 * * * *', type: 'curl' });
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({ body: { id: 7 }, path: '/cronjobs/load/info' }),
    );

    await updateCronTask(session, { ...detail!.raw, spec: '0 4 * * *' });
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ id: 7, name: 'health', spec: '0 4 * * *' }),
        path: '/cronjobs/update',
      }),
    );

    await createCronTask(session, { name: 'new task', spec: '0 3 * * *', type: 'curl' });
    expect(session.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { name: 'new task', spec: '0 3 * * *', type: 'curl' },
        path: '/cronjobs',
      }),
    );
  });

  it('loads the next runs for a spec', async () => {
    const session = sessionMock(() => ok(['2026-11-30 03:00:00']));

    expect(await fetchNextRuns(session, '0 3 * * *')).toEqual(['2026-11-30 03:00:00']);
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({ body: { spec: '0 3 * * *' }, path: '/cronjobs/next' }),
    );
  });
});
