// i18n-allow-cjk-file -- fixtures keep the panel's Chinese remarks/aliases.
import {
  daysUntil,
  parseAcmeAccounts,
  parseCertificates,
  parseCertificate,
  parseCreatedCertificateId,
  parseHttpsConfig,
  parseWebsiteDetail,
  parseWebsiteDomainEntries,
  parseWebsiteDomains,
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
        id: 4,
        primaryDomain: 'blog.example.com',
        protocol: 'HTTP',
        proxy: '',
        proxyType: '',
        siteDir: '/opt/1panel/www/sites/blog/index',
        sitePath: '/opt/1panel/www/sites/blog',
        status: 'Running',
        type: 'static',
      }),
    ).toMatchObject({ id: 4, primaryDomain: 'blog.example.com', type: 'static' });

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
  });

  it('keeps domain ids for deletion', () => {
    expect(
      parseWebsiteDomainEntries([
        { domain: 'blog.example.com', id: 4, port: 80, ssl: false, websiteId: 4 },
      ]),
    ).toEqual([{ domain: 'blog.example.com', id: 4, port: 80, ssl: false }]);
  });

  it('drops key material from certificate payloads', () => {    const raw = {
      autoRenew: true,
      description: '',
      domains: 'blog.example.com, www.example.com',
      expireDate: '2026-12-10T00:00:00.000Z',
      id: 2,
      organization: 'LE',
      pem: '-----BEGIN CERTIFICATE-----secret',
      primaryDomain: 'blog.example.com',
      privateKey: '-----BEGIN PRIVATE KEY-----secret',
      provider: "Let's Encrypt",
      startDate: '2026-09-10T00:00:00.000Z',
      status: 'ready',
      type: 'dv',
    };

    const parsed = parseCertificate(raw, NOW);
    expect(parsed.domains).toEqual(['blog.example.com', 'www.example.com']);
    expect(parsed).not.toHaveProperty('pem');
    expect(parsed).not.toHaveProperty('privateKey');
    expect(JSON.stringify(parseCertificates({ items: [raw] }, NOW))).not.toContain('secret');
  });

  it('maps HTTPS config and ignores a zero certificate id', () => {
    expect(
      parseHttpsConfig(
        {
          SSL: {
            domains: 'blog.example.com',
            expireDate: '2026-12-10T00:00:00.000Z',
            id: 2,
            primaryDomain: 'blog.example.com',
            provider: "Let's Encrypt",
            status: 'ready',
          },
          enable: true,
          httpConfig: 'HTTPToHTTPS',
          httpsPort: '443',
        },
        NOW,
      ),
    ).toMatchObject({ certificateId: 2, enable: true, httpConfig: 'HTTPToHTTPS' });

    expect(
      parseHttpsConfig({ SSL: { id: 0 }, enable: false, httpConfig: '', httpsPort: '443' }),
    ).toMatchObject({ certificate: null, certificateId: 0, enable: false });
  });

  it('keeps only the ACME fields the apply form needs', () => {
    const parsed = parseAcmeAccounts({
      items: [
        {
          id: 1,
          keyType: 'RSA2048',
          privateKey: '-----BEGIN PRIVATE KEY-----secret',
          type: 'letsencrypt',
        },
        { id: 0, keyType: 'EC256', type: 'zerossl' },
      ],
      total: 2,
    });

    expect(parsed).toEqual([{ id: 1, keyType: 'RSA2048', type: 'letsencrypt' }]);
    expect(JSON.stringify(parsed)).not.toContain('secret');
  });

  it('reads the created certificate id and the failure message', () => {
    expect(parseCreatedCertificateId({ id: 3 })).toBe(3);
    expect(parseCreatedCertificateId({ id: '3' })).toBe(0);

    expect(
      parseCertificate({ id: 3, message: 'acme: rejectedIdentifier', status: 'applyError' }, NOW),
    ).toMatchObject({ id: 3, message: 'acme: rejectedIdentifier', status: 'applyError' });
  });
});
