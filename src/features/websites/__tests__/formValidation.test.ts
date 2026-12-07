import type { ProxyRule, WebsiteDomainEntry, WebsiteSummary } from '../api/types';
import {
  buildCreateWebsiteBody,
  buildProxyRuleUpdateBody,
  buildUpstream,
  canDeleteDomain,
  classifyWebsiteWriteMessage,
  isProxyRuleEditable,
  isValidDomain,
  issueOf,
  knownDomains,
  normalizeDomain,
  parseUpstream,
  sortProxyRules,
  validateCreateWebsite,
  validateDomainAddition,
  validateProxyRule,
} from '../formValidation';

function site(overrides: Partial<WebsiteSummary> = {}): WebsiteSummary {
  return {
    alias: '',
    appName: '',
    id: 1,
    primaryDomain: 'demo.local',
    remark: '',
    runtimeName: '',
    runtimeType: '',
    sitePath: '',
    sslDaysLeft: null,
    sslExpireDate: '',
    status: 'Running',
    type: 'proxy',
    ...overrides,
  };
}

function rule(overrides: Partial<ProxyRule> = {}): ProxyRule {
  return {
    cache: false,
    cacheTime: 0,
    content: 'location ^~ / { proxy_pass http://127.0.0.1:8080; }',
    cors: false,
    enable: true,
    filePath: '/proxy/root.conf',
    match: '/',
    modifier: '^~',
    name: 'root',
    proxyHost: '$host',
    proxyPass: 'http://127.0.0.1:8080',
    proxySSLName: '$proxy_host',
    replaces: null,
    sni: false,
    sslVerify: false,
    ...overrides,
  };
}

describe('domain validation', () => {
  it('accepts panel-verified domains', () => {
    expect(isValidDomain('example.com')).toBe(true);
    expect(isValidDomain('demo.local')).toBe(true);
    expect(isValidDomain('a-b.example.com')).toBe(true);
    expect(isValidDomain('EXAMPLE.COM')).toBe(true);
  });

  it('rejects malformed domains', () => {
    expect(isValidDomain('')).toBe(false);
    expect(isValidDomain('localhost')).toBe(false);
    expect(isValidDomain('bad domain')).toBe(false);
    expect(isValidDomain('-bad.com')).toBe(false);
    expect(isValidDomain('bad-.com')).toBe(false);
  });

  it('normalizes case and whitespace', () => {
    expect(normalizeDomain('  Demo.Local ')).toBe('demo.local');
  });

  it('collects primary domains and aliases', () => {
    const domains = knownDomains([site({ alias: 'www.demo.local, cn.demo.local' })]);
    expect(domains.has('demo.local')).toBe(true);
    expect(domains.has('www.demo.local')).toBe(true);
    expect(domains.has('cn.demo.local')).toBe(true);
  });
});

describe('upstream parsing', () => {
  it('parses http/https with default ports', () => {
    expect(parseUpstream('http://127.0.0.1:8080')).toEqual({
      host: '127.0.0.1',
      port: 8080,
      protocol: 'http',
    });
    expect(parseUpstream('https://api.example.com')).toEqual({
      host: 'api.example.com',
      port: 443,
      protocol: 'https',
    });
    expect(parseUpstream('http://host/')).toEqual({ host: 'host', port: 80, protocol: 'http' });
  });

  it('rejects missing protocol, paths and out-of-range ports', () => {
    expect(parseUpstream('127.0.0.1:8080')).toBeNull();
    expect(parseUpstream('http://host/api')).toBeNull();
    expect(parseUpstream('http://host:70000')).toBeNull();
  });

  it('builds an explicit upstream', () => {
    expect(buildUpstream('http', '127.0.0.1', 8080)).toBe('http://127.0.0.1:8080');
  });
});

describe('validateCreateWebsite', () => {
  const base = {
    primaryDomain: 'new.local',
    protocol: 'http' as const,
    remark: '',
    upstreamHost: '127.0.0.1',
    upstreamPort: 8080,
  };

  it('accepts a complete form', () => {
    expect(validateCreateWebsite(base, new Set())).toEqual([]);
  });

  it('reports domain, duplicate, remark and port issues separately', () => {
    expect(
      issueOf(validateCreateWebsite({ ...base, primaryDomain: '' }, new Set()), 'primaryDomain')
        ?.code,
    ).toBe('required');
    expect(
      issueOf(validateCreateWebsite({ ...base, primaryDomain: 'bad' }, new Set()), 'primaryDomain')
        ?.code,
    ).toBe('domainFormat');
    expect(
      issueOf(
        validateCreateWebsite({ ...base, primaryDomain: 'demo.local' }, new Set(['demo.local'])),
        'primaryDomain',
      )?.code,
    ).toBe('duplicateDomain');
    expect(
      issueOf(validateCreateWebsite({ ...base, remark: 'x'.repeat(31) }, new Set()), 'remark')
        ?.code,
    ).toBe('remarkTooLong');
    expect(
      issueOf(validateCreateWebsite({ ...base, upstreamHost: ' ' }, new Set()), 'upstreamHost')
        ?.code,
    ).toBe('required');
    expect(
      issueOf(validateCreateWebsite({ ...base, upstreamPort: 0 }, new Set()), 'upstreamPort')?.code,
    ).toBe('portRange');
    expect(
      issueOf(validateCreateWebsite({ ...base, upstreamPort: 70000 }, new Set()), 'upstreamPort')
        ?.code,
    ).toBe('portRange');
  });
});

describe('validateProxyRule', () => {
  it('accepts a simple rule', () => {
    expect(validateProxyRule({ path: '/api', upstream: 'http://127.0.0.1:9090' }, ['/'])).toEqual(
      [],
    );
  });

  it('reports path format and conflicts, excluding the current path', () => {
    expect(
      issueOf(validateProxyRule({ path: 'api', upstream: 'http://a:1' }, []), 'path')?.code,
    ).toBe('pathFormat');
    expect(
      issueOf(validateProxyRule({ path: '/a b', upstream: 'http://a:1' }, []), 'path')?.code,
    ).toBe('pathFormat');
    expect(
      issueOf(validateProxyRule({ path: '/api', upstream: 'http://a:1' }, ['/api']), 'path')?.code,
    ).toBe('pathConflict');
    expect(
      issueOf(
        validateProxyRule({ path: '/api', upstream: 'http://a:1' }, ['/api'], '/api'),
        'path',
      ),
    ).toBeUndefined();
  });

  it('requires a full upstream URL', () => {
    expect(
      issueOf(validateProxyRule({ path: '/', upstream: '127.0.0.1:80' }, []), 'upstream')?.code,
    ).toBe('upstreamFormat');
  });
});

describe('request builders', () => {
  it('builds the verified POST /websites body', () => {
    expect(
      buildCreateWebsiteBody(
        {
          primaryDomain: 'New.Local',
          protocol: 'https',
          remark: 'demo',
          upstreamHost: '127.0.0.1',
          upstreamPort: 8443,
        },
        1,
      ),
    ).toEqual({
      IPV6: false,
      alias: 'new.local',
      appType: 'new',
      domains: [{ allowFirewall: false, domain: 'new.local', port: 80, ssl: false }],
      enableSSL: false,
      proxy: 'https://127.0.0.1:8443',
      proxyType: 'tcp',
      remark: 'demo',
      type: 'proxy',
      webSiteGroupID: 1,
    });
  });

  it('builds the verified proxy edit body and preserves fields', () => {
    expect(
      buildProxyRuleUpdateBody({
        match: '/api',
        rule: rule({ name: 'api' }),
        upstream: 'http://127.0.0.1:9090',
        websiteId: 2,
      }),
    ).toMatchObject({
      id: 2,
      match: '/api',
      name: 'api',
      operate: 'edit',
      proxyHost: '$host',
      proxyPass: 'http://127.0.0.1:9090',
      sslVerify: false,
    });
  });
});

describe('rule editability and ordering', () => {
  it('marks advanced rules read-only', () => {
    expect(isProxyRuleEditable(rule())).toBe(true);
    expect(isProxyRuleEditable(rule({ cache: true }))).toBe(false);
    expect(isProxyRuleEditable(rule({ cors: true }))).toBe(false);
    expect(isProxyRuleEditable(rule({ sslVerify: true }))).toBe(false);
    expect(isProxyRuleEditable(rule({ replaces: { a: 'b' } }))).toBe(false);
    expect(isProxyRuleEditable(rule({ content: 'location / { rewrite ^ /x; }' }))).toBe(false);
  });

  it('puts the default rule first and sorts the rest by path', () => {
    expect(
      sortProxyRules([
        rule({ match: '/z', name: 'z' }),
        rule({ match: '/', name: 'root' }),
        rule({ match: '/a', name: 'a' }),
      ]).map((item) => item.match),
    ).toEqual(['/', '/a', '/z']);
  });
});

describe('classifyWebsiteWriteMessage', () => {
  it('separates duplicate alias, invalid domain and rule conflicts', () => {
    expect(classifyWebsiteWriteMessage('Internal server error: Alias already exists')).toBe(
      'aliasExists',
    );
    expect(classifyWebsiteWriteMessage('Invalid domain format: bad domain')).toBe('domainInvalid');
    expect(classifyWebsiteWriteMessage('ErrNameIsExist')).toBe('ruleConflict');
    expect(classifyWebsiteWriteMessage('boom')).toBe('unknown');
  });
});

describe('domain management', () => {
  function entry(id: number, domain: string): WebsiteDomainEntry {
    return { domain, id, port: 80, ssl: false };
  }

  it('validates additions against existing primary and alias domains', () => {
    const existing = new Set(['blog.example.com', 'www.example.com']);
    expect(validateDomainAddition('', existing)).toBe('required');
    expect(validateDomainAddition('bad domain', existing)).toBe('domainFormat');
    expect(validateDomainAddition('WWW.example.com', existing)).toBe('duplicateDomain');
    expect(validateDomainAddition(' cn.example.com ', existing)).toBeNull();
  });

  it('protects the primary domain and the last remaining domain', () => {
    const entries = [entry(4, 'blog.example.com'), entry(5, 'www.example.com')];
    expect(canDeleteDomain(entries[0]!, entries, 'blog.example.com')).toBe(false);
    expect(canDeleteDomain(entries[1]!, entries, 'blog.example.com')).toBe(true);
    expect(canDeleteDomain(entries[0]!, [entries[0]!], 'other.example.com')).toBe(false);
  });
});
