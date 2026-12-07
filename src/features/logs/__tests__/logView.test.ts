// i18n-allow-cjk-file -- fixture text mirrors panel messages.
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import type { SiteLogPage } from '../api/types';
import {
  SITE_LOG_MAX_REQUESTS,
  formatLoginLine,
  formatOperationLine,
  formatSshLine,
  formatSystemLine,
  loadSiteLogTail,
  siteLogState,
  stateFromError,
  systemLogState,
} from '../logView';

function errorOf(kind: 'permission' | 'unsupported' | 'business'): PanelRequestError {
  return new PanelRequestError({
    kind,
    message: '测试错误',
    retryable: false,
  });
}

function page(overrides: Partial<SiteLogPage>): SiteLogPage {
  return { content: '', enable: true, end: false, path: '/log/access.log', ...overrides };
}

describe('log states', () => {
  it('separates permission and version failures from unknown errors', () => {
    expect(stateFromError(errorOf('permission'))).toBe('no-permission');
    expect(stateFromError(errorOf('unsupported'))).toBe('unsupported');
    expect(stateFromError(errorOf('business'))).toBe('unknown');
    expect(stateFromError(new Error('boom'))).toBe('unknown');
  });

  it('treats a disabled site log as not collected, not empty', () => {
    expect(siteLogState(page({ enable: false }), 0)).toBe('not-collected');
    expect(siteLogState(page({ content: 'line' }), 1)).toBe('ready');
    expect(siteLogState(page({ content: '' }), 0)).toBe('empty');
  });

  it('treats a missing journal source or a status message as not collected', () => {
    expect(
      systemLogState(
        { keywordFilterSupported: true, message: '尚未开启', source: '', version: '' },
        0,
      ),
    ).toBe('not-collected');
    expect(
      systemLogState(
        { keywordFilterSupported: true, message: '', source: 'journalctl', version: '' },
        0,
      ),
    ).toBe('empty');
  });
});

describe('log line formatting', () => {
  it('formats each source with its own fields', () => {
    expect(
      formatOperationLine({
        createdAt: '2026-12-01T22:50:55.113Z',
        detail: '扫描系统垃圾文件',
        id: 1,
        ip: '10.0.0.2',
        method: 'post',
        path: '/toolbox/scan',
        source: 'toolbox',
        status: 'Success',
        user: 'admin',
      }),
    ).toBe('[2026-12-01 22:50:55] admin@10.0.0.2 扫描系统垃圾文件 (Success)');

    expect(
      formatLoginLine({
        agent: 'curl',
        createdAt: '2026-11-30T16:09:54.000Z',
        id: 2,
        ip: '10.0.0.3',
        status: 'Failed',
        user: 'admin',
      }),
    ).toBe('[2026-11-30 16:09:54] admin@10.0.0.3 curl (Failed)');

    expect(
      formatSshLine({
        address: '10.0.0.4',
        area: 'Intranet',
        authMode: 'password',
        date: '2026-12-01 08:00:00',
        dateIso: '2026-12-01T00:00:00Z',
        id: '3',
        port: '22',
        status: 'Success',
        user: 'root',
      }),
    ).toBe('[2026-12-01 08:00:00] root@10.0.0.4:22 password (Success)');

    expect(formatSystemLine({ message: 'started', priority: '6', service: 'docker', time: '08:00' })).toBe(
      '[08:00] [6/docker] started',
    );
  });
});

describe('loadSiteLogTail', () => {
  it('returns page 1 when the file fits in one page', async () => {
    const result = await loadSiteLogTail(async () =>
      page({ content: 'a\nb', end: true }),
    );
    expect(result.pageNumber).toBe(1);
    expect(result.page.content).toBe('a\nb');
    expect(result.truncated).toBe(false);
  });

  it('does not read further when the log is not collected', async () => {
    const fetchPage = jest.fn(async () => page({ enable: false }));
    const result = await loadSiteLogTail(fetchPage);
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(result.page.enable).toBe(false);
  });

  it('walks to the last page instead of showing the oldest chunk', async () => {
    const pages: Record<number, SiteLogPage> = {
      1: page({ content: '1\n2' }),
      2: page({ content: '3\n4' }),
      3: page({ content: '5', end: true }),
      4: page({ content: '', end: true }),
      6: page({ content: '', end: true }),
      8: page({ content: '', end: true }),
    };
    const fetchPage = jest.fn(async (pageNumber: number) => {
      const found = pages[pageNumber];
      return found ?? page({ content: '', end: true });
    });

    const result = await loadSiteLogTail(fetchPage, 2);
    expect(result.pageNumber).toBe(3);
    expect(result.page.content).toBe('5');
    expect(result.truncated).toBe(false);
  });

  it('marks a truncated read when the request budget runs out', async () => {
    const fetchPage = jest.fn(async () => page({ content: 'line' }));
    const result = await loadSiteLogTail(fetchPage, 2);
    expect(result.truncated).toBe(true);
    expect(fetchPage).toHaveBeenCalledTimes(SITE_LOG_MAX_REQUESTS);
  });
});
