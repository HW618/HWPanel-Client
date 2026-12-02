// i18n-allow-cjk-file -- fixtures keep the panel's Chinese remarks/aliases.
import {
  daysUntil,
  parseAcmeAccounts,
  parseWebsiteDetail,
  parseWebsiteDomains,
  parseWebsiteProxies,
  parseWebsiteSsl,
  parseWebsites,
} from '../parse';

const NOW = Date.parse('2026-11-30T00:00:00.000Z');

describe('website parsers', () => {
  it('computes SSL days and treats the zero date as no certificate', () => {
    expect(daysUntil('2026-12-10T00:00:00.000Z', NOW)).toBe(10);
    expect(daysUntil('2026-11-20T00:00:00.000Z', NOW)).toBe(-10);
    expect(daysUntil('0001-01-01T00:00:00Z', NOW)).toBeNull();
    expect(daysUntil('', NOW)).toBeNull();
    expect(daysUntil('nonsense', NOW)).toBeNull();
  });

  it('maps the website list', () => {
    const [site] = parseWebsites(
      {
        items: [
          {
            alias: '博客',
            appName: '',
            favorite: true,
            id: 4,
            primaryDomain: 'blog.example.com',
            remark: '备注',
            runtimeName: '',
            runtimeType: '',
            sitePath: '/opt/1panel/www/sites/blog',
            sslExpireDate: '2026-12-10T00:00:00.000Z',
            status: 'Running',
            type: 'static',
          },
        ],
        total: 1,
      },
      NOW,
    );

    expect(site).toEqual({
      alias: '博客',
      appName: '',
      favorite: true,
      id: 4,
      primaryDomain: 'blog.example.com',
      remark: '备注',
      runtimeName: '',
      runtimeType: '',
      sitePath: '/opt/1panel/www/sites/blog',
      sslDaysLeft: 10,
      sslExpireDate: '2026-12-10T00:00:00.000Z',
      status: 'Running',
      type: 'static',
    });
  });

  it('maps the detail, domains and certificate', () => {
    expect(
      parseWebsiteDetail({
        alias: '博客',
        favorite: true,
        id: 4,
        primaryDomain: 'blog.example.com',
        protocol: 'HTTP',
        proxy: '',
        proxyType: '',
        siteDir: '/opt/1panel/www/sites/blog/index',
        sitePath: '/opt/1panel/www/sites/blog',
        status: 'Running',
        type: 'static',
        webSiteGroupId: 9,
      }),
    ).toMatchObject({
      favorite: true,
      id: 4,
      primaryDomain: 'blog.example.com',
      type: 'static',
      websiteGroupId: 9,
    });

    expect(
      parseWebsiteDomains([
        { domain: 'blog.example.com', port: 80, ssl: false, websiteId: 4 },
        { domain: 'www.example.com', port: 443, ssl: true, websiteId: 4 },
      ]),
    ).toEqual([
      { domain: 'blog.example.com', port: 80, ssl: false },
      { domain: 'www.example.com', port: 443, ssl: true },
    ]);

    expect(
      parseWebsiteSsl(
        {
          expireDate: '2026-12-10T00:00:00.000Z',
          provider: "Let's Encrypt",
          startDate: '2026-09-10T00:00:00.000Z',
          status: 'ready',
        },
        NOW,
      ),
    ).toEqual({
      daysLeft: 10,
      expireDate: '2026-12-10T00:00:00.000Z',
      provider: "Let's Encrypt",
      startDate: '2026-09-10T00:00:00.000Z',
      status: 'ready',
    });
  });

  it('tolerates unexpected payloads', () => {
    expect(parseWebsites(null)).toEqual([]);
    expect(parseWebsiteDomains({})).toEqual([]);
    expect(parseWebsiteSsl(null).daysLeft).toBeNull();
    expect(parseAcmeAccounts({})).toEqual([]);
    expect(parseWebsiteProxies(null)).toEqual([]);
  });

  it('maps ACME accounts and proxy rules', () => {
    expect(
      parseAcmeAccounts({
        items: [
          { email: 'ops@example.com', id: 7, keyType: 'EC256', type: 'letsencrypt' },
          { email: '', id: 0, keyType: 'RSA2048', type: 'zerossl' },
        ],
      }),
    ).toEqual([{ email: 'ops@example.com', id: 7, keyType: 'EC256', type: 'letsencrypt' }]);

    expect(
      parseWebsiteProxies([
        {
          allowCredentials: true,
          allowHeaders: 'Content-Type',
          allowMethods: 'GET,POST',
          allowOrigins: '*',
          cache: true,
          cacheTime: 30,
          cacheUnit: 'm',
          cors: true,
          enable: true,
          id: 4,
          match: '/api',
          modifier: '=',
          name: 'api',
          preflight: true,
          proxyHost: '$host',
          proxyPass: 'https://127.0.0.1:8080',
          proxySSLName: 'backend.local',
          replaces: { old: 'new' },
          serverCacheTime: 10,
          serverCacheUnit: 'm',
          sni: true,
          sslVerify: true,
        },
        { id: 4, name: '' },
      ]),
    ).toEqual([
      {
        allowCredentials: true,
        allowHeaders: 'Content-Type',
        allowMethods: 'GET,POST',
        allowOrigins: '*',
        cache: true,
        cacheTime: 30,
        cacheUnit: 'm',
        cors: true,
        enable: true,
        id: 4,
        match: '/api',
        modifier: '=',
        name: 'api',
        preflight: true,
        proxyHost: '$host',
        proxyPass: 'https://127.0.0.1:8080',
        proxySSLName: 'backend.local',
        replaces: { old: 'new' },
        serverCacheTime: 10,
        serverCacheUnit: 'm',
        sni: true,
        sslVerify: true,
      },
    ]);
  });
});
