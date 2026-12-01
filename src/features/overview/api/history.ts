import type { PanelSession } from '@/core/auth/PanelSession';

import { PanelRequestError } from './overview';

/**
 * Monitor history (contracts/api/monitor.md §1–2, verified on v2.5.1):
 * `POST /hosts/monitor/search` with `{param, io, network, startTime, endTime}`
 * returns one entry per source: `base` (cpu/memory/load), `io`, `network`.
 * `io` values are B/s; `network` values are KB/s and are converted here.
 */

export type HistoryRange = '1h' | '6h' | '24h';
export type HistoryTab = 'cpu' | 'memory' | 'disk' | 'network';

export const HISTORY_RANGE_MS: Record<HistoryRange, number> = {
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
};

export interface MonitorSetting {
  enabled: boolean;
  intervalSeconds?: number;
  storeDays?: number;
}

export interface HistoryPoint {
  at: number;
  value: number;
}

export interface HistorySeries {
  unit: 'percent' | 'B/s';
  points: HistoryPoint[];
}

const PARAM_BY_TAB: Record<HistoryTab, string> = {
  cpu: 'cpu',
  memory: 'memory',
  disk: 'io',
  network: 'network',
};

const SOURCE_BY_TAB: Record<HistoryTab, string> = {
  cpu: 'base',
  memory: 'base',
  disk: 'io',
  network: 'network',
};

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Settings arrive as strings (`"300"`), samples as numbers. */
function num(source: Record<string, unknown>, key: string): number {
  const value = source[key];
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export async function fetchMonitorSetting(session: PanelSession): Promise<MonitorSetting> {
  const outcome = await session.request<unknown>({
    method: 'GET',
    path: '/hosts/monitor/setting',
  });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  const source = record(outcome.data);
  return {
    enabled: source?.monitorStatus === 'Enable',
    intervalSeconds: source == null ? undefined : num(source, 'monitorInterval') || undefined,
    storeDays: source == null ? undefined : num(source, 'monitorStoreDays') || undefined,
  };
}

export async function fetchHistory(
  session: PanelSession,
  input: { tab: HistoryTab; range: HistoryRange; now?: number },
): Promise<HistorySeries> {
  const endTime = input.now ?? Date.now();
  const outcome = await session.request<unknown>({
    method: 'POST',
    path: '/hosts/monitor/search',
    body: {
      param: PARAM_BY_TAB[input.tab],
      io: 'all',
      network: 'all',
      startTime: new Date(endTime - HISTORY_RANGE_MS[input.range]).toISOString(),
      endTime: new Date(endTime).toISOString(),
    },
  });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }

  return {
    unit: input.tab === 'disk' || input.tab === 'network' ? 'B/s' : 'percent',
    points: parseSeries(outcome.data, input.tab),
  };
}

function parseSeries(data: unknown, tab: HistoryTab): HistoryPoint[] {
  if (!Array.isArray(data)) {
    return [];
  }
  const source = data
    .map((entry) => record(entry))
    .find((entry) => entry?.param === SOURCE_BY_TAB[tab]);
  if (source == null || !Array.isArray(source.value)) {
    return [];
  }

  const points: HistoryPoint[] = [];
  for (const entry of source.value) {
    const sample = record(entry);
    if (sample == null) {
      continue;
    }
    const at = Date.parse(String(sample.createdAt ?? ''));
    if (!Number.isFinite(at)) {
      continue;
    }
    points.push({ at, value: metricValue(sample, tab) });
  }
  return points.sort((a, b) => a.at - b.at);
}

function metricValue(sample: Record<string, unknown>, tab: HistoryTab): number {
  switch (tab) {
    case 'cpu':
      return num(sample, 'cpu');
    case 'memory':
      return num(sample, 'memory');
    case 'disk':
      return num(sample, 'read');
    case 'network':
      // Panel stores KB/s; the UI formats bytes/s like the live cards.
      return num(sample, 'down') * 1024;
  }
}
