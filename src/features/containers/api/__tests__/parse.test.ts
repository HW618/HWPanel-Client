import type { ContainerDetail, ContainerPort } from '../types';
import {
  parseContainerDetail,
  parseContainerItems,
  parseContainerStates,
  parseListStats,
  parseStatusCounts,
} from '../parse';

const item = (overrides: Record<string, unknown> = {}) => ({
  appInstallName: '',
  appName: '',
  containerID: 'd8cbb2902242f1dfc4b5953dd8e98bffa3a652d5d87dc0544c0b86577b3bd194',
  createTime: '2026-11-30 19:42:27',
  description: '',
  hasUpdate: false,
  imageID: '7fc0',
  imageName: 'nginx:alpine',
  isFromApp: false,
  isFromCompose: false,
  isPinned: false,
  latestVersion: '',
  name: 'web',
  network: ['172.17.0.2'],
  ports: ['0.0.0.0:8080->80/tcp', ':::8080->80/tcp'],
  runTime: 'Up 11 seconds',
  state: 'running',
  targetImage: '',
  websites: null,
  ...overrides,
});

describe('parseContainerItems', () => {
  it('parses the paged search payload and collapses duplicate bindings', () => {
    const result = parseContainerItems({ total: 1, items: [item()] });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      image: 'nginx:alpine',
      name: 'web',
      runTime: 'Up 11 seconds',
      state: 'running',
    });
    expect(result[0]?.ports).toEqual([{ container: '80', host: '8080', protocol: 'tcp' }]);
  });

  it('survives a null page and unknown state', () => {
    expect(parseContainerItems({ total: 0, items: null })).toEqual([]);
    expect(parseContainerItems(null)).toEqual([]);
    expect(parseContainerItems({ items: [item({ state: 'weird' })] })[0]?.state).toBe('weird');
  });
});

describe('parseContainerStates', () => {
  it('maps container name to the state used by the detail view', () => {
    expect(
      parseContainerStates([
        { name: 'web', state: 'running' },
        { name: 'idle', state: 'exited' },
        { state: 'running' },
      ]),
    ).toEqual(
      new Map([
        ['web', 'running'],
        ['idle', 'exited'],
      ]),
    );
    expect(parseContainerStates(null)).toEqual(new Map());
  });
});

describe('parseListStats', () => {
  it('merges the batch stats by container name', () => {
    const stats = parseListStats([
      {
        containerID: 'x',
        containerName: 'web',
        cpuPercent: 1.5,
        memoryCache: 0,
        memoryLimit: 4_000,
        memoryPercent: 0.148,
        memoryUsage: 6_221_824,
        percpuUsage: 0,
        systemUsage: 0,
        cpuTotalUsage: 0,
      },
    ]);

    expect(stats.get('web')).toEqual({ cpuPercent: 1.5, memMB: 5.9, memPercent: 0.148 });
  });
});

describe('parseStatusCounts', () => {
  it('sums filter buckets', () => {
    const counts = parseStatusCounts({
      running: 3,
      paused: 0,
      restarting: 0,
      removing: 0,
      exited: 2,
      dead: 1,
      created: 0,
      containerCount: 6,
    });

    expect(counts).toEqual({ abnormal: 1, all: 6, running: 3, stopped: 2 });
  });
});

describe('parseContainerDetail', () => {
  it('maps info networks, ports, envs and restart policy', () => {
    const detail: ContainerDetail = parseContainerDetail('web', {
      cmd: ['nginx'],
      env: ['PATH=/bin', 'NGINX_VERSION=1.31.10', 'PANEL_REDIS_ROOT_PASSWORD=pass1234'],
      exposedPorts: [{ containerPort: '80', hostIP: '', hostPort: '8080', protocol: 'tcp' }],
      image: 'nginx:alpine',
      name: 'web',
      networks: [{ ipv4: '172.17.0.2', macAddr: 'x', network: 'bridge' }],
      restartPolicy: 'always',
      volumes: [
        {
          containerDir: '/usr/share/nginx/html',
          mode: 'rw',
          shared: 'rprivate',
          sourceDir: '/srv/web',
          type: 'bind',
        },
      ],
    });

    expect(detail.image).toBe('nginx:alpine');
    expect(detail.restartPolicy).toBe('always');
    expect(detail.networks).toEqual([{ ip: '172.17.0.2', name: 'bridge' }]);
    expect(detail.mounts).toEqual([
      { mode: 'rw', source: '/srv/web', target: '/usr/share/nginx/html' },
    ]);
    expect(detail.ports).toEqual<ContainerPort[]>([
      { container: '80', host: '8080', protocol: 'tcp' },
    ]);
    expect(detail.envs).toEqual([
      { key: 'PATH', sensitive: false, value: '/bin' },
      { key: 'NGINX_VERSION', sensitive: false, value: '1.31.10' },
      { key: 'PANEL_REDIS_ROOT_PASSWORD', sensitive: true, value: 'pass1234' },
    ]);
  });

  it('maps panel volume objects and ignores malformed entries', () => {
    const detail = parseContainerDetail('web', {
      name: 'web',
      volumes: [
        {
          containerDir: '/usr/local/openresty/nginx/modules/1panel',
          mode: 'ro',
          shared: 'rprivate',
          sourceDir: '/opt/1panel/apps/openresty/openresty/modules',
          type: 'bind',
        },
        {
          containerDir: '/data',
          shared: 'rprivate',
          sourceDir: '/opt/1panel/apps/redis/redis-demo/data',
          type: 'bind',
        },
        null,
        'legacy-string',
      ],
    });

    expect(detail.mounts).toEqual([
      {
        mode: 'ro',
        source: '/opt/1panel/apps/openresty/openresty/modules',
        target: '/usr/local/openresty/nginx/modules/1panel',
      },
      {
        mode: '',
        source: '/opt/1panel/apps/redis/redis-demo/data',
        target: '/data',
      },
    ]);
  });

  it('falls back to ipv6/string network entries when ipv4 is absent', () => {
    const detail = parseContainerDetail('web', {
      name: 'web',
      networks: [
        { ipv6: 'fd00::2', network: 'v6net' },
        '172.19.0.2',
        { macAddr: 'x', network: 'nonet' },
      ],
      volumes: null,
    });

    expect(detail.networks).toEqual([
      { ip: 'fd00::2', name: 'v6net' },
      { ip: '172.19.0.2', name: '' },
      { ip: '', name: 'nonet' },
    ]);
  });
});
