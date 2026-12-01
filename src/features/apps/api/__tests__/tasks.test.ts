import type { PanelSession } from '@/core/auth/PanelSession';
import { createPanelError } from '@/core/errors/catalogue';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import { createSessionTaskReader, readTaskLog } from '../tasks';

function sessionMock(responder: (request: unknown) => unknown) {
  return {
    request: jest.fn(async (request: unknown) => responder(request)),
  } as unknown as PanelSession & { request: jest.Mock };
}

describe('task log API', () => {
  it('reads the latest task tail and normalizes the fields', async () => {
    const session = sessionMock(() => ({
      data: { lines: ['a', 1, 'b'], taskStatus: 'Executing', totalLines: 12 },
      ok: true,
    }));

    await expect(readTaskLog(session, 'task-1')).resolves.toEqual({
      lines: ['a', 'b'],
      taskStatus: 'Executing',
      totalLines: 12,
    });
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { latest: true, page: 1, pageSize: 500, taskID: 'task-1' },
        method: 'POST',
        path: '/logs/tasks/read',
      }),
    );
  });

  it('returns empty defaults for an unexpected payload', async () => {
    const session = sessionMock(() => ({ data: null, ok: true }));

    await expect(readTaskLog(session, 'task-2')).resolves.toEqual({
      lines: [],
      taskStatus: '',
      totalLines: 0,
    });
  });

  it('throws PanelRequestError when the transport request fails', async () => {
    const panelError = createPanelError({ kind: 'network' });
    const session = sessionMock(() => ({ error: panelError, ok: false }));

    await expect(readTaskLog(session, 'task-err')).rejects.toThrow(PanelRequestError);
    await expect(readTaskLog(session, 'task-err')).rejects.toMatchObject({ panelError });
  });

  it('binds the session into a TaskReader', async () => {
    const session = sessionMock(() => ({
      data: { lines: ['done'], taskStatus: 'Success', totalLines: 1 },
      ok: true,
    }));
    const reader = createSessionTaskReader(session);

    await expect(reader('task-3')).resolves.toEqual({
      lines: ['done'],
      taskStatus: 'Success',
      totalLines: 1,
    });
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({ body: expect.objectContaining({ taskID: 'task-3' }) }),
    );
  });
});
