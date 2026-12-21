// i18n-allow-cjk-file -- asserts the localized detail survives parsing.
import {
  parseLoginLogs,
  parseOperationLogs,
  parseSiteLogPage,
  parseSshLoginLogs,
  parseStringList,
  parseSystemLogPage,
  parseSystemLogStatus,
} from '../parse';

describe('log parsers', () => {
  it('keeps only the whitelisted operation fields and drops credential metadata', () => {
    const parsed = parseOperationLogs({
      items: [
        {
          apiKeyID: 'legacy:secret',
          apiKeyName: 'Legacy Key',
          createdAt: '2026-12-01T22:50:55Z',
          detailEN: 'scan System Junk Files',
          detailZH: '扫描系统垃圾文件',
          id: 55,
          ip: '10.0.0.2',
          latency: 107354241,
          method: 'post',
          path: '/toolbox/scan',
          source: 'toolbox',
          status: 'Success',
          user: 'admin',
          userAgent: 'curl/8.7.1',
        },
      ],
      total: 1,
    });

    expect(parsed.total).toBe(1);
    expect(parsed.items[0]).toEqual({
      createdAt: '2026-12-01T22:50:55Z',
      detail: '扫描系统垃圾文件',
      id: 55,
      ip: '10.0.0.2',
      method: 'post',
      path: '/toolbox/scan',
      source: 'toolbox',
      status: 'Success',
      user: 'admin',
    });
    expect(parsed.items[0]).not.toHaveProperty('apiKeyID');
    expect(parsed.items[0]).not.toHaveProperty('userAgent');
  });

  it('parses login logs and treats null items as empty', () => {
    expect(parseLoginLogs({ items: null, total: 0 })).toEqual({ items: [], total: 0 });
    expect(
      parseLoginLogs({
        items: [
          {
            agent: 'node',
            createdAt: '2026-11-30T16:06:37Z',
            id: 16,
            ip: '10.0.0.3',
            status: 'Success',
            user: 'admin',
          },
        ],
        total: 1,
      }).items[0]?.agent,
    ).toBe('node');
  });

  it('parses SSH rows using dateStr and never fails on a null list', () => {
    const parsed = parseSshLoginLogs({
      items: [
        {
          address: '10.0.0.4',
          area: 'Intranet',
          authMode: 'password',
          date: '2026-12-01T00:00:00Z',
          dateStr: '2026-12-01 08:00:00',
          message: 'ErrAuth',
          port: '22',
          status: 'Failed',
          user: 'root',
        },
      ],
      total: 1,
    });
    expect(parsed.items[0]).toMatchObject({
      address: '10.0.0.4',
      date: '2026-12-01 08:00:00',
      dateIso: '2026-12-01T00:00:00Z',
      status: 'Failed',
      user: 'root',
    });
    expect(parsed.items[0]).not.toHaveProperty('message');
    expect(parseSshLoginLogs({ items: null, total: 0 }).items).toEqual([]);
  });

  it('drops the raw journal payload', () => {
    const parsed = parseSystemLogPage({
      hasMore: true,
      items: [
        {
          message: 'started',
          priority: '6',
          raw: '{"_CMDLINE":"secret"}',
          service: 'docker.service',
          time: '2026-12-01 23:01:44',
        },
      ],
      nextCursor: 'cursor-2',
      source: 'journalctl',
    });
    expect(parsed).toEqual({
      hasMore: true,
      items: [
        {
          message: 'started',
          priority: '6',
          service: 'docker.service',
          time: '2026-12-01 23:01:44',
        },
      ],
      nextCursor: 'cursor-2',
      source: 'journalctl',
    });
    expect(parsed.items[0]).not.toHaveProperty('raw');
  });

  it('parses the system status and string lists', () => {
    expect(
      parseSystemLogStatus({
        keywordFilterSupported: true,
        message: '',
        source: 'journalctl',
        version: 'systemd 255',
      }),
    ).toEqual({
      keywordFilterSupported: true,
      message: '',
      source: 'journalctl',
      version: 'systemd 255',
    });
    expect(parseStringList(['a', 1, 'b'])).toEqual(['a', 'b']);
    expect(parseStringList(null)).toEqual([]);
  });

  it('parses site log pages, defaulting a missing content to empty', () => {
    expect(
      parseSiteLogPage({ content: null, enable: false, end: false, path: '' }),
    ).toEqual({ content: '', enable: false, end: false, path: '' });
    expect(
      parseSiteLogPage({ content: 'line', enable: true, end: true, path: '/log/access.log' }),
    ).toEqual({ content: 'line', enable: true, end: true, path: '/log/access.log' });
  });
});
