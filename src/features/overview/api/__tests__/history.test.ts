import { createPanelError } from '@/core/errors';
import type { PanelSession } from '@/core/auth/PanelSession';
import type { TransportOutcome } from '@/core/transport/envelope';

import { HISTORY_RANGE_MS, fetchHistory, fetchMonitorSetting } from '../history';
import { PanelRequestError } from '../overview';

function ok<T>(data: T): TransportOutcome<T> {
  return { data, envelope: { code: 200, data, message: '' }, ok: true, status: 200 };
}

function failure(): TransportOutcome<never> {
  return { envelope: null, error: createPanelError({ kind: 'network' }), ok: false, status: null };
}

function fakeSession(outcome: TransportOutcome<unknown>) {
  return { request: jest.fn().mockResolvedValue(outcome) } as unknown as PanelSession & {
    request: jest.Mock;
  };
}

const historyPayload = [
  {
    param: 'base',
    date: ['2026-11-30T18:15:02+08:00'],
    value: [
      {
        createdAt: '2026-11-30T18:15:02.115917176+08:00',
        cpu: 12.5,
        memory: 25,
        loadUsage: 0.08,
        cpuLoad1: 0.01,
        cpuLoad5: 0.09,
        cpuLoad15: 0.05,
      },
      {
        createdAt: '2026-11-30T18:20:02.115917176+08:00',
        cpu: 20,
        memory: 30,
        loadUsage: 0.1,
        cpuLoad1: 0.02,
        cpuLoad5: 0.1,
        cpuLoad15: 0.06,
      },
    ],
  },
  {
    param: 'io',
    date: [],
    value: [
      { createdAt: '2026-11-30T18:15:02.137393088+08:00', name: 'all', read: 2048, write: 1024 },
    ],
  },
  {
    param: 'network',
    date: [],
    value: [{ createdAt: '2026-11-30T18:15:02.143242072+08:00', name: 'all', up: 1.5, down: 2.5 }],
  },
];

describe('HISTORY_RANGE_MS', () => {
  it('maps the three ranges to milliseconds', () => {
    expect(HISTORY_RANGE_MS['1h']).toBe(3_600_000);
    expect(HISTORY_RANGE_MS['6h']).toBe(21_600_000);
    expect(HISTORY_RANGE_MS['24h']).toBe(86_400_000);
  });
});

describe('fetchMonitorSetting', () => {
  it('reads monitorStatus from the setting endpoint', async () => {
    const session = fakeSession(ok({ monitorStatus: 'Enable', monitorInterval: '300' }));

    const setting = await fetchMonitorSetting(session);

    expect(session.request).toHaveBeenCalledWith({
      method: 'GET',
      path: '/hosts/monitor/setting',
    });
    expect(setting).toEqual({ enabled: true, intervalSeconds: 300, storeDays: undefined });
  });

  it('treats Disable as disabled', async () => {
    const setting = await fetchMonitorSetting(fakeSession(ok({ monitorStatus: 'Disable' })));
    expect(setting.enabled).toBe(false);
  });
});

describe('fetchHistory', () => {
  it('posts the range and returns cpu points as percentages', async () => {
    const session = fakeSession(ok(historyPayload));

    const series = await fetchHistory(session, { range: '1h', tab: 'cpu' });

    expect(session.request).toHaveBeenCalledWith({
      method: 'POST',
      path: '/hosts/monitor/search',
      body: expect.objectContaining({ param: 'cpu', io: 'all', network: 'all' }),
    });
    expect(series?.points).toHaveLength(2);
    expect(series?.points[0]?.value).toBeCloseTo(12.5);
    expect(series?.points[1]?.value).toBeCloseTo(20);
    expect(series?.unit).toBe('percent');
  });

  it('returns io read bytes per second for the disk tab', async () => {
    const series = await fetchHistory(fakeSession(ok(historyPayload)), {
      range: '1h',
      tab: 'disk',
    });

    expect(series?.points[0]?.value).toBe(2048);
    expect(series?.unit).toBe('B/s');
  });

  it('converts network KB/s to bytes per second', async () => {
    const series = await fetchHistory(fakeSession(ok(historyPayload)), {
      range: '1h',
      tab: 'network',
    });

    expect(series?.points[0]?.value).toBeCloseTo(2.5 * 1024);
  });

  it('returns an empty series when the panel has no samples', async () => {
    const session = fakeSession(ok([]));
    const series = await fetchHistory(session, { range: '6h', tab: 'memory' });
    expect(series?.points).toEqual([]);
  });

  it('throws a PanelRequestError on transport failure', async () => {
    await expect(
      fetchHistory(fakeSession(failure()), { range: '24h', tab: 'cpu' }),
    ).rejects.toBeInstanceOf(PanelRequestError);
  });
});
