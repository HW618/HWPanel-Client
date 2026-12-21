// i18n-allow-cjk-file -- test labels only; no UI copy.
import type { SshLoginLog } from '@/features/logs/api/types';

import {
  aggregateSshFailures,
  ipInCidr,
  isIpInList,
  isPrivateIp,
  mergeBlacklist,
  type BatchFilterOptions,
} from '../batch';

function log(overrides: Partial<SshLoginLog> = {}): SshLoginLog {
  return {
    address: '',
    area: '',
    authMode: '',
    date: '',
    dateIso: '',
    id: 'id',
    port: '22',
    status: 'Failed',
    user: 'root',
    ...overrides,
  };
}

function options(overrides: Partial<BatchFilterOptions> = {}): BatchFilterOptions {
  return {
    banned: [],
    excludedIps: [],
    excludedUsers: [],
    ignore: [],
    minFailures: 1,
    now: Date.parse('2026-12-07T12:00:00Z'),
    windowMs: null,
    ...overrides,
  };
}

describe('ipInCidr', () => {
  it('matches IPv4 and IPv6 ranges and bare addresses', () => {
    expect(ipInCidr('192.168.1.5', '192.168.0.0/16')).toBe(true);
    expect(ipInCidr('10.0.0.5', '192.168.0.0/16')).toBe(false);
    expect(ipInCidr('127.0.0.1', '127.0.0.0/8')).toBe(true);
    expect(ipInCidr('2001:db8::1', '2001:db8::/32')).toBe(true);
    expect(ipInCidr('2001:db9::1', '2001:db8::/32')).toBe(false);
    expect(ipInCidr('::1', '::1/128')).toBe(true);
    expect(ipInCidr('10.0.0.5', '10.0.0.5')).toBe(true);
  });

  it('rejects malformed input instead of guessing', () => {
    expect(ipInCidr('not-an-ip', '10.0.0.0/8')).toBe(false);
    expect(ipInCidr('10.0.0.5', '10.0.0.0/33')).toBe(false);
    expect(ipInCidr('10.0.0.5', '10.0.0.0/')).toBe(false);
    expect(ipInCidr('10.0.0.5', '2001:db8::/32')).toBe(false);
  });
});

describe('isIpInList', () => {
  it('accepts exact entries and CIDR entries', () => {
    expect(isIpInList('203.0.113.9', ['203.0.113.9'])).toBe(true);
    expect(isIpInList('203.0.113.9', ['203.0.113.0/24'])).toBe(true);
    expect(isIpInList('203.0.114.9', ['203.0.113.0/24'])).toBe(false);
  });
});

describe('isPrivateIp', () => {
  it('flags private, loopback, link-local and CGNAT ranges', () => {
    expect(isPrivateIp('10.0.0.1')).toBe(true);
    expect(isPrivateIp('172.16.5.5')).toBe(true);
    expect(isPrivateIp('172.32.0.1')).toBe(false);
    expect(isPrivateIp('192.168.1.1')).toBe(true);
    expect(isPrivateIp('127.0.0.1')).toBe(true);
    expect(isPrivateIp('169.254.1.1')).toBe(true);
    expect(isPrivateIp('100.64.0.1')).toBe(true);
    expect(isPrivateIp('8.8.8.8')).toBe(false);
    expect(isPrivateIp('::1')).toBe(true);
    expect(isPrivateIp('fe80::1')).toBe(true);
    expect(isPrivateIp('fc00::1')).toBe(true);
    expect(isPrivateIp('2001:db8::1')).toBe(false);
    expect(isPrivateIp('::ffff:192.168.1.1')).toBe(true);
  });
});

describe('aggregateSshFailures', () => {
  it('groups failed logins by address and ignores successes and blank addresses', () => {
    const items = [
      log({ address: '203.0.113.9', date: '11:00', dateIso: '2026-12-07T11:00:00Z', user: 'root' }),
      log({
        address: '203.0.113.9',
        date: '10:00',
        dateIso: '2026-12-07T10:00:00Z',
        user: 'admin',
      }),
      log({ address: '203.0.113.9', date: '09:00', dateIso: '2026-12-07T09:00:00Z', user: 'root' }),
      log({ address: '198.51.100.7', date: '08:00', dateIso: '2026-12-07T08:00:00Z' }),
      log({ address: '192.168.1.5', date: '11:30', dateIso: '2026-12-07T11:30:00Z' }),
      log({ address: '192.168.1.5', date: '11:31', dateIso: '2026-12-07T11:31:00Z' }),
      log({ address: '10.0.0.5', date: '06:00', dateIso: '2026-12-07T06:00:00Z', user: 'deploy' }),
      log({
        address: '203.0.113.9',
        date: '11:59',
        dateIso: '2026-12-07T11:59:00Z',
        status: 'Success',
      }),
      log({ address: '', date: '11:00', dateIso: '2026-12-07T11:00:00Z' }),
    ];

    const result = aggregateSshFailures(items, options({ ignore: ['127.0.0.0/8'] }));

    expect(result.scanned).toBe(7);
    expect(result.missingTime).toBe(0);
    expect(result.candidates.map((item) => [item.address, item.count])).toEqual([
      ['203.0.113.9', 3],
      ['192.168.1.5', 2],
      ['198.51.100.7', 1],
      ['10.0.0.5', 1],
    ]);
    expect(result.candidates[0]).toMatchObject({
      firstSeenLabel: '09:00',
      lastSeenLabel: '11:00',
      users: ['admin', 'root'],
    });
    expect(result.candidates[1]?.reason).toBe('private');
    expect(result.candidates[1]?.disabled).toBe(false);
    expect(result.candidates[1]?.selectAllEligible).toBe(false);
    expect(result.observedUsers).toEqual([
      { count: 5, value: 'root' },
      { count: 1, value: 'admin' },
      { count: 1, value: 'deploy' },
    ]);
    expect(result.observedIps[0]).toEqual({ count: 3, value: '203.0.113.9' });
    expect(result.coverage).toMatchObject({ from: '06:00', to: '11:31' });
  });

  it('applies the time window, exclusions and list membership', () => {
    const items = [
      log({ address: '203.0.113.9', date: '11:00', dateIso: '2026-12-07T11:00:00Z' }),
      log({
        address: '203.0.113.9',
        date: '09:00',
        dateIso: '2026-12-07T09:00:00Z',
        user: 'admin',
      }),
      log({ address: '198.51.100.7', date: '11:10', dateIso: '2026-12-07T11:10:00Z' }),
      log({ address: '203.0.113.11', date: '11:20', dateIso: '2026-12-07T11:20:00Z' }),
      log({ address: '203.0.113.12', date: '11:30', dateIso: '2026-12-07T11:30:00Z' }),
      log({ address: '203.0.113.13', date: '', dateIso: '' }),
      log({
        address: '203.0.113.14',
        date: '11:50',
        dateIso: '2026-12-07T11:50:00Z',
        user: 'deploy',
      }),
    ];

    const result = aggregateSshFailures(
      items,
      options({
        banned: ['203.0.113.12'],
        excludedIps: ['198.51.100.7'],
        excludedUsers: ['deploy'],
        ignore: ['203.0.113.11'],
        windowMs: 2 * 60 * 60 * 1000,
      }),
    );

    expect(result.scanned).toBe(7);
    expect(result.missingTime).toBe(1);
    expect(result.candidates.map((item) => item.address)).toEqual([
      '203.0.113.12',
      '203.0.113.11',
      '203.0.113.9',
    ]);
    expect(result.candidates[2]?.count).toBe(1);
    expect(result.candidates[1]).toMatchObject({ disabled: true, reason: 'whitelist' });
    expect(result.candidates[0]).toMatchObject({ disabled: true, reason: 'banned' });
    expect(result.observedIps.map((item) => item.value)).toEqual(
      expect.arrayContaining(['198.51.100.7', '203.0.113.14']),
    );
    expect(result.observedUsers.map((item) => item.value)).toEqual(
      expect.arrayContaining(['root', 'deploy']),
    );
    expect(result.coverage).toMatchObject({ from: '11:00', to: '11:50' });
  });

  it('honours the minimum failure count and returns an empty result cleanly', () => {
    const items = [
      log({ address: '203.0.113.9', dateIso: '2026-12-07T11:00:00Z' }),
      log({ address: '203.0.113.9', dateIso: '2026-12-07T11:01:00Z' }),
      log({ address: '198.51.100.7', dateIso: '2026-12-07T11:02:00Z' }),
    ];

    expect(
      aggregateSshFailures(items, options({ minFailures: 2 })).candidates.map(
        (item) => item.address,
      ),
    ).toEqual(['203.0.113.9']);
    expect(aggregateSshFailures([], options())).toMatchObject({
      candidates: [],
      coverage: null,
      missingTime: 0,
      scanned: 0,
    });
  });
});

describe('mergeBlacklist', () => {
  it('preserves existing order and skips duplicates or CIDR-covered additions', () => {
    expect(
      mergeBlacklist(
        ['203.0.113.9', '198.51.100.0/24'],
        ['198.51.100.7', '203.0.113.10', '203.0.113.9', '  ', '203.0.113.10'],
      ),
    ).toEqual(['203.0.113.9', '198.51.100.0/24', '203.0.113.10']);
  });
});
