import { parseComposeItems } from '../compose';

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
          env: '',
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
