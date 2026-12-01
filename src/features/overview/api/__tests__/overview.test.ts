import { createPanelError } from '@/core/errors';
import type { PanelSession } from '@/core/auth/PanelSession';
import type { TransportOutcome } from '@/core/transport/envelope';

import {
  PanelRequestError,
  fetchHostSummary,
  fetchNetOptions,
  fetchSnapshot,
  fetchTopProcesses,
  overviewKeys,
} from '../overview';

function ok<T>(data: T): TransportOutcome<T> {
  return { data, envelope: { code: 200, data, message: '' }, ok: true, status: 200 };
}

function failure(): TransportOutcome<never> {
  return {
    envelope: null,
    error: createPanelError({ kind: 'network' }),
    ok: false,
    status: null,
  };
}

function fakeSession(outcome: TransportOutcome<unknown>) {
  return { request: jest.fn().mockResolvedValue(outcome) } as unknown as PanelSession & {
    request: jest.Mock;
  };
}

describe('overviewKeys', () => {
  it('always starts with the server id', () => {
    expect(overviewKeys.host('srv-1')[0]).toBe('srv-1');
    expect(overviewKeys.snapshot('srv-1')[0]).toBe('srv-1');
    expect(overviewKeys.processes('srv-1', 'cpu')[0]).toBe('srv-1');
    expect(overviewKeys.processes('srv-1', 'cpu')).not.toEqual(
      overviewKeys.processes('srv-1', 'memory'),
    );
  });
});

describe('fetchSnapshot', () => {
  it('requests the current endpoint and parses it', async () => {
    const session = fakeSession(ok({ cpuPercent: 12.5, uptime: 60 }));

    const snapshot = await fetchSnapshot(session);

    expect(session.request).toHaveBeenCalledWith({
      method: 'GET',
      path: '/dashboard/current/all/all',
    });
    expect(snapshot).toMatchObject({ cpuPercent: 12.5, uptimeSeconds: 60 });
  });

  it('throws a PanelRequestError carrying the panel error', async () => {
    const session = fakeSession(failure());

    await expect(fetchSnapshot(session)).rejects.toBeInstanceOf(PanelRequestError);
    await expect(fetchSnapshot(session)).rejects.toMatchObject({
      panelError: { kind: 'network' },
    });
  });
});

describe('fetchSnapshot options', () => {
  it('uses the requested network interface', async () => {
    const session = fakeSession(ok({ cpuPercent: 1 }));

    await fetchSnapshot(session, { net: 'eth0' });

    expect(session.request).toHaveBeenCalledWith({
      method: 'GET',
      path: '/dashboard/current/all/eth0',
    });
  });
});

describe('fetchNetOptions', () => {
  it('returns the interface list', async () => {
    const session = fakeSession(ok(['all', 'eth0', 'lo']));

    expect(await fetchNetOptions(session)).toEqual(['all', 'eth0', 'lo']);
    expect(session.request).toHaveBeenCalledWith({
      method: 'GET',
      path: '/hosts/monitor/netoptions',
    });
  });

  it('returns an empty list on failure', async () => {
    expect(await fetchNetOptions(fakeSession(failure()))).toEqual([]);
  });
});

describe('fetchHostSummary', () => {
  it('requests the base endpoint', async () => {
    const session = fakeSession(ok({ hostname: 'host-a', cpuCores: 2 }));

    const summary = await fetchHostSummary(session);

    expect(session.request).toHaveBeenCalledWith({
      method: 'GET',
      path: '/dashboard/base/all/all',
    });
    expect(summary).toEqual({
      hostname: 'host-a',
      os: '',
      ipAddress: undefined,
      cpuCores: 2,
      cpuLogicalCores: 2,
      cpuModelName: undefined,
    });
  });

  it('returns null instead of failing the page', async () => {
    expect(await fetchHostSummary(fakeSession(failure()))).toBeNull();
  });
});

describe('fetchTopProcesses', () => {
  it('uses the cpu endpoint for the cpu sort', async () => {
    const session = fakeSession(ok([{ name: 'a', pid: 1, percent: 5, memory: 0 }]));

    const rows = await fetchTopProcesses(session, 'cpu');

    expect(session.request).toHaveBeenCalledWith({
      method: 'GET',
      path: '/dashboard/current/top/cpu',
    });
    expect(rows).toHaveLength(1);
  });

  it('uses the mem endpoint for the memory sort', async () => {
    const session = fakeSession(ok([]));

    await fetchTopProcesses(session, 'memory');

    expect(session.request).toHaveBeenCalledWith({
      method: 'GET',
      path: '/dashboard/current/top/mem',
    });
  });

  it('throws a PanelRequestError on failure', async () => {
    await expect(fetchTopProcesses(fakeSession(failure()), 'cpu')).rejects.toBeInstanceOf(
      PanelRequestError,
    );
  });
});
