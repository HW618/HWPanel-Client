import type { PanelSession } from '@/core/auth/PanelSession';

import { PanelRequestError } from '@/core/errors/PanelRequestError';

import {
  fetchContainerDetail,
  fetchContainers,
  fetchContainerStatus,
  openContainerLogs,
  operateContainer,
} from '../containers';

function sessionMock(responder: (path: string) => unknown) {
  return {
    openLogStream: jest.fn(async () => (async function* () {})()),
    request: jest.fn(async (request: { path: string }) => responder(request.path)),
  } as unknown as PanelSession & {
    openLogStream: jest.Mock;
    request: jest.Mock;
  };
}

const ok = (data: unknown) => ({ data, ok: true as const });

describe('fetchContainers', () => {
  it('merges the search page with batch stats', async () => {
    const session = sessionMock((path) => {
      if (path === '/containers/search') {
        return ok({
          items: [
            {
              containerID: 'a',
              createTime: '2026-11-30 19:42:27',
              imageName: 'nginx:alpine',
              isFromCompose: false,
              name: 'web',
              ports: ['0.0.0.0:8080->80/tcp'],
              runTime: 'Up 1 minute',
              state: 'running',
            },
          ],
          total: 1,
        });
      }
      return ok([
        {
          containerName: 'web',
          cpuPercent: 2,
          memoryUsage: 2_097_152,
          memoryPercent: 0.5,
        },
      ]);
    });

    const rows = await fetchContainers(session);

    expect(rows).toHaveLength(1);
    expect(rows[0]?.stats).toEqual({ cpuPercent: 2, memMB: 2, memPercent: 0.5 });
  });

  it('keeps the list usable when stats fail', async () => {
    const session = sessionMock((path) =>
      path === '/containers/search'
        ? ok({
            items: [
              { containerID: 'a', imageName: 'alpine', name: 'idle', ports: [], state: 'exited' },
            ],
            total: 1,
          })
        : { error: { kind: 'network', message: 'down', retryable: true }, ok: false as const },
    );

    const rows = await fetchContainers(session);

    expect(rows[0]?.stats).toBeUndefined();
  });
});

describe('fetchContainerStatus', () => {
  it('throws a PanelRequestError on business failures', async () => {
    const session = sessionMock(() => ({
      error: { kind: 'business', message: 'docker down', retryable: false },
      ok: false as const,
    }));

    await expect(fetchContainerStatus(session)).rejects.toBeInstanceOf(PanelRequestError);
  });
});

describe('fetchContainerDetail', () => {
  it('posts the container name and merges the authoritative state from /containers/list', async () => {
    const session = sessionMock((path) => {
      if (path === '/containers/list') {
        return ok([
          { name: 'web', state: 'running' },
          { name: 'idle', state: 'exited' },
        ]);
      }
      return ok({ env: [], image: 'nginx', name: 'web' });
    });

    const detail = await fetchContainerDetail(session, 'web');

    expect(detail.name).toBe('web');
    expect(detail.state).toBe('running');
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({ body: { name: 'web' }, method: 'POST', path: '/containers/info' }),
    );
    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({ body: {}, method: 'POST', path: '/containers/list' }),
    );
  });

  it('still returns the info payload when the state list fails', async () => {
    const session = sessionMock((path) =>
      path === '/containers/list'
        ? { error: { kind: 'network', message: 'down', retryable: true }, ok: false as const }
        : ok({ env: [], image: 'nginx', name: 'web' }),
    );

    const detail = await fetchContainerDetail(session, 'web');

    expect(detail.name).toBe('web');
    expect(detail.state).toBe('');
  });
});

describe('operateContainer', () => {
  it('sends the panel operation name', async () => {
    const session = sessionMock(() => ok(null));

    await operateContainer(session, 'remove', 'web');

    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { names: ['web'], operation: 'remove' },
        path: '/containers/operate',
      }),
    );
  });
});

describe('openContainerLogs', () => {
  it('builds the SSE path with tail/follow', async () => {
    const session = sessionMock(() => ok(null));
    const controller = new AbortController();

    await openContainerLogs(session, {
      follow: true,
      name: 'web',
      signal: controller.signal,
      tail: 200,
    });

    expect(session.openLogStream).toHaveBeenCalledWith({
      path: '/containers/search/log?container=web&since=all&tail=200&follow=true&timestamp=false',
      signal: controller.signal,
    });
  });
});
