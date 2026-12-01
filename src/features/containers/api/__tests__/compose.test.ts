import {
  parseComposeItems,
  fetchComposeYaml,
  openComposeLogs,
  operateCompose,
  saveComposeYaml,
} from '../compose';
import type { PanelSession } from '@/core/auth/PanelSession';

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

describe('parseComposeItems', () => {
  it('maps the paged compose payload', () => {
    const items = parseComposeItems({
      total: 1,
      items: [
        {
          containerCount: 2,
          containers: [
            {
              containerID: 'a',
              createTime: '2026-11-30',
              name: 'demo-api',
              ports: [],
              state: 'running',
            },
            {
              containerID: 'b',
              createTime: '2026-11-30',
              name: 'demo-cache',
              ports: [],
              state: 'exited',
            },
          ],
          createdAt: '2026-11-30 19:43:15',
          env: 'FOO=bar',
          isPinned: false,
          name: 'demo',
          path: '/opt/1panel/docker/compose/demo/docker-compose.yml',
          runningCount: 1,
          workdir: '/opt/1panel/docker/compose/demo',
        },
      ],
    });

    expect(items).toEqual([
      {
        configFile: '/opt/1panel/docker/compose/demo/docker-compose.yml',
        containers: [
          { name: 'demo-api', state: 'running' },
          { name: 'demo-cache', state: 'exited' },
        ],
        name: 'demo',
        path: '/opt/1panel/docker/compose/demo/docker-compose.yml',
        paths: ['/opt/1panel/docker/compose/demo/docker-compose.yml'],
        running: 1,
        total: 2,
        updatedAt: '2026-11-30 19:43:15',
        env: 'FOO=bar',
        workdir: '/opt/1panel/docker/compose/demo',
      },
    ]);
  });

  it('supports multiple comma-separated yaml paths', () => {
    const item = parseComposeItems({
      items: [
        {
          containerCount: 0,
          containers: null,
          name: 'multi',
          path: '/a/docker-compose.yml,/a/docker-compose.override.yml',
          runningCount: 0,
        },
      ],
    })[0];

    expect(item?.paths).toEqual(['/a/docker-compose.yml', '/a/docker-compose.override.yml']);
    expect(item?.path).toBe('/a/docker-compose.yml');
  });
});

describe('fetchComposeYaml', () => {
  it('reads the file through /files/content', async () => {
    const session = sessionMock(() => ok({ content: 'services:\n  web:\n    image: nginx\n' }));

    await expect(fetchComposeYaml(session, '/opt/app/docker-compose.yml')).resolves.toBe(
      'services:\n  web:\n    image: nginx\n',
    );
    expect(session.request).toHaveBeenCalledWith({
      body: { path: '/opt/app/docker-compose.yml' },
      method: 'POST',
      path: '/files/content',
    });
  });
});

describe('saveComposeYaml', () => {
  it('posts the yaml with the 10-minute timeout', async () => {
    const session = sessionMock(() => ok(null));

    await saveComposeYaml(session, {
      content: 'services: {}\n',
      detailPath: '/opt/demo/docker-compose.yml',
      env: '',
      name: 'demo',
      paths: ['/opt/demo/docker-compose.yml'],
    });

    expect(session.request).toHaveBeenCalledWith({
      body: {
        content: 'services: {}\n',
        detailPath: '/opt/demo/docker-compose.yml',
        env: '',
        forcePull: false,
        name: 'demo',
        path: '/opt/demo/docker-compose.yml',
      },
      method: 'POST',
      path: '/containers/compose/update',
      timeoutMs: 600_000,
    });
  });

  it('forwards the project env and the rebuild pull flag', async () => {
    const session = sessionMock(() => ok(null));

    await saveComposeYaml(session, {
      content: 'services: {}\n',
      detailPath: '/opt/demo/docker-compose.yml',
      env: 'FOO=bar',
      forcePull: true,
      name: 'demo',
      paths: ['/opt/demo/docker-compose.yml'],
    });

    expect(session.request).toHaveBeenCalledWith({
      body: {
        content: 'services: {}\n',
        detailPath: '/opt/demo/docker-compose.yml',
        env: 'FOO=bar',
        forcePull: true,
        name: 'demo',
        path: '/opt/demo/docker-compose.yml',
      },
      method: 'POST',
      path: '/containers/compose/update',
      timeoutMs: 600_000,
    });
  });

  it('sends every project file as path and the edited file as detailPath', async () => {
    const session = sessionMock(() => ok(null));

    await saveComposeYaml(session, {
      content: 'services: {}\n',
      detailPath: '/opt/demo/docker-compose.override.yml',
      env: '',
      name: 'demo',
      paths: ['/opt/demo/docker-compose.yml', '/opt/demo/docker-compose.override.yml'],
    });

    expect(session.request).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          detailPath: '/opt/demo/docker-compose.override.yml',
          path: '/opt/demo/docker-compose.yml,/opt/demo/docker-compose.override.yml',
        }),
      }),
    );
  });
});

describe('operateCompose', () => {
  it('posts the operation with name and path', async () => {
    const session = sessionMock(() => ok(null));

    await operateCompose(session, {
      name: 'demo',
      operation: 'rebuild',
      path: '/opt/demo/docker-compose.yml',
    });

    expect(session.request).toHaveBeenCalledWith({
      body: {
        name: 'demo',
        operation: 'rebuild',
        path: '/opt/demo/docker-compose.yml',
        withFile: true,
      },
      method: 'POST',
      path: '/containers/compose/operate',
      timeoutMs: 600_000,
    });
  });
});

describe('openComposeLogs', () => {
  it('uses the compose query parameter', async () => {
    const session = sessionMock(() => ok(null));
    const controller = new AbortController();

    await openComposeLogs(session, {
      follow: false,
      path: '/opt/demo/docker-compose.yml',
      signal: controller.signal,
      tail: 100,
    });

    expect(session.openLogStream).toHaveBeenCalledWith({
      path: '/containers/search/log?compose=%2Fopt%2Fdemo%2Fdocker-compose.yml&since=all&tail=100&follow=false&timestamp=false',
      signal: controller.signal,
    });
  });
});
