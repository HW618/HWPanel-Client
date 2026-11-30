import type { PanelSession } from '@/core/auth/PanelSession';
import type { PanelError } from '@/contracts/errors';

import { parseHostSummary, parseProcessRows, parseResourceSnapshot } from './parse';
import type { HostSummary, ProcessRow, ProcessSort, ResourceSnapshot } from './types';

/**
 * Overview endpoints (contracts/api/monitor.md §1–2). Every query key starts
 * with the server id so switching servers never reuses another panel's data
 * (docs/architecture.md §3).
 */

export const overviewKeys = {
  host: (serverId: string) => [serverId, 'overview', 'host'] as const,
  snapshot: (serverId: string) => [serverId, 'overview', 'snapshot'] as const,
  processes: (serverId: string, sort: ProcessSort) =>
    [serverId, 'overview', 'processes', sort] as const,
};

export class PanelRequestError extends Error {
  constructor(readonly panelError: PanelError) {
    super(panelError.message);
    this.name = 'PanelRequestError';
  }
}

async function requestOrThrow<T>(session: PanelSession, path: string): Promise<T> {
  const outcome = await session.request<T>({ method: 'GET', path });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return outcome.data;
}

/** Static host facts; only fetched on entry, manual refresh or server switch. */
export async function fetchHostSummary(session: PanelSession): Promise<HostSummary | null> {
  const outcome = await session.request<unknown>({
    method: 'GET',
    path: '/dashboard/base/all/all',
  });
  // A missing host strip must never fail the whole overview.
  return outcome.ok ? parseHostSummary(outcome.data) : null;
}

export async function fetchSnapshot(session: PanelSession): Promise<ResourceSnapshot> {
  const data = await requestOrThrow<unknown>(session, '/dashboard/current/all/all');
  return (
    parseResourceSnapshot(data) ?? {
      cpuPercent: 0,
      load: { l1: 0, l5: 0, l15: 0 },
      memory: { total: 0, used: 0, percent: 0 },
      swap: { total: 0, used: 0, percent: 0 },
      disks: [],
      io: { readBytes: 0, writeBytes: 0 },
      net: { sent: 0, recv: 0 },
      uptimeSeconds: 0,
    }
  );
}

export async function fetchTopProcesses(
  session: PanelSession,
  sort: ProcessSort,
): Promise<ProcessRow[]> {
  const path = sort === 'memory' ? '/dashboard/current/top/mem' : '/dashboard/current/top/cpu';
  return parseProcessRows(await requestOrThrow<unknown>(session, path));
}
