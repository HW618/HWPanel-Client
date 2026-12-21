import Storage from 'expo-sqlite/kv-store';

import {
  centerCacheId,
  clearLogCache,
  LOG_CACHE_TTL_MS,
  readCenterLogCache,
  readSiteLogCache,
  siteCacheId,
  writeCenterLogCache,
  writeSiteLogCache,
  type CachedCenterLogPage,
  type CachedSiteLogPage,
} from '../cache';

const SERVER = 'srv-cache-test';

function centerPage(overrides: Partial<CachedCenterLogPage> = {}): CachedCenterLogPage {
  return {
    cursor: '',
    hasMore: false,
    lines: ['line one', 'line two'],
    system: false,
    total: 2,
    ...overrides,
  };
}

function sitePage(): CachedSiteLogPage {
  return {
    page: {
      content: '192.168.1.1 - - "GET / HTTP/1.1" 200 12',
      enable: true,
      end: true,
      path: '/opt/1panel/www/sites/demo/log/access.log',
    },
    pageNumber: 3,
    truncated: false,
  };
}

beforeEach(async () => {
  await clearLogCache(SERVER);
});

afterEach(async () => {
  await clearLogCache(SERVER);
  jest.restoreAllMocks();
});

describe('log cache', () => {
  it('round-trips one centre page', async () => {
    const id = centerCacheId('panel-ops', 50);
    await writeCenterLogCache(SERVER, id, centerPage());

    expect(await readCenterLogCache(SERVER, id)).toEqual(centerPage());
  });

  it('returns null for a different source or an expired page', async () => {
    const id = centerCacheId('panel-ops', 50);
    await writeCenterLogCache(SERVER, id, centerPage());

    expect(await readCenterLogCache(SERVER, centerCacheId('panel-login', 50))).toBeNull();

    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000);
    await writeCenterLogCache(SERVER, id, centerPage());
    now.mockReturnValue(1_000 + LOG_CACHE_TTL_MS + 1);

    expect(await readCenterLogCache(SERVER, id)).toBeNull();
  });

  it('round-trips the SSH rows needed by the blacklist handoff', async () => {
    const id = centerCacheId('ssh-login', 50);
    const page = centerPage({
      sshItems: [
        {
          address: '203.0.113.42',
          area: 'Unknown',
          authMode: 'password',
          date: '2026 Dec 12 08:00:00',
          dateIso: '2026-12-12T08:00:00+08:00',
          id: 'ssh-1',
          port: '22',
          status: 'Failed',
          user: 'root',
        },
      ],
      total: null,
    });
    await writeCenterLogCache(SERVER, id, page);

    expect(await readCenterLogCache(SERVER, id)).toEqual(page);
  });

  it('round-trips one site tail page', async () => {
    const id = siteCacheId(7, 'access.log', 50);
    await writeSiteLogCache(SERVER, id, sitePage());

    expect(await readSiteLogCache(SERVER, id)).toEqual(sitePage());
  });

  it('drops every page for a deleted server', async () => {
    const center = centerCacheId('panel-ops', 50);
    const site = siteCacheId(7, 'access.log', 50);
    await writeCenterLogCache(SERVER, center, centerPage());
    await writeSiteLogCache(SERVER, site, sitePage());

    await clearLogCache(SERVER);

    expect(await readCenterLogCache(SERVER, center)).toBeNull();
    expect(await readSiteLogCache(SERVER, site)).toBeNull();
  });

  it('propagates storage failures instead of pretending the cache was cleared', async () => {
    jest.spyOn(Storage, 'removeItem').mockRejectedValueOnce(new Error('storage gone'));

    await expect(clearLogCache(SERVER)).rejects.toThrow('storage gone');
  });
});
