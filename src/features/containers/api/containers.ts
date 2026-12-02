import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import {
  parseContainerDetail,
  parseContainerItems,
  parseListStats,
  parseStatusCounts,
} from './parse';
import type {
  ContainerAction,
  ContainerDetail,
  ContainerStatusCounts,
  ContainerSummary,
} from './types';

export const containerKeys = {
  list: (serverId: string) => [serverId, 'containers', 'list'] as const,
  status: (serverId: string) => [serverId, 'containers', 'status'] as const,
  detail: (serverId: string, name: string) => [serverId, 'containers', 'detail', name] as const,
};

export { PanelRequestError };

async function postOrThrow<T>(
  session: PanelSession,
  path: string,
  body: unknown,
  timeoutMs?: number,
): Promise<T> {
  const outcome = await session.request<T>({ body, method: 'POST', path, timeoutMs });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return outcome.data;
}

const SEARCH_BODY = {
  order: 'descending',
  orderBy: 'createdAt',
  page: 1,
  pageSize: 200,
  state: 'all',
};

/** Search items + batch stats, merged by container name. */
export async function fetchContainers(session: PanelSession): Promise<ContainerSummary[]> {
  const [page, stats] = await Promise.all([
    postOrThrow<unknown>(session, '/containers/search', SEARCH_BODY),
    session.request<unknown>({ body: undefined, method: 'GET', path: '/containers/list/stats' }),
  ]);

  const merged = parseContainerItems(page);
  if (stats.ok) {
    const byName = parseListStats(stats.data);
    return merged.map((item) => ({ ...item, stats: byName.get(item.name) }));
  }
  return merged;
}

export async function fetchContainerStatus(session: PanelSession): Promise<ContainerStatusCounts> {
  const outcome = await session.request<unknown>({ method: 'GET', path: '/containers/status' });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return parseStatusCounts(outcome.data);
}

/**
 * `/containers/info` returns the inspect-backed detail but no `state`, so the
 * detail page used to render "stopped" while the list showed "running".
 * Fetch the list row as well and merge the live state/created time back in.
 */
async function fetchContainerRow(
  session: PanelSession,
  name: string,
): Promise<ContainerSummary | null> {
  const outcome = await session.request<unknown>({
    body: { ...SEARCH_BODY, name },
    method: 'POST',
    path: '/containers/search',
  });
  if (!outcome.ok) {
    return null;
  }
  return parseContainerItems(outcome.data).find((item) => item.name === name) ?? null;
}

export async function fetchContainerDetail(
  session: PanelSession,
  name: string,
): Promise<ContainerDetail> {
  const [info, row] = await Promise.all([
    postOrThrow<unknown>(session, '/containers/info', { name }),
    fetchContainerRow(session, name),
  ]);
  const detail = parseContainerDetail(name, info);
  if (row != null) {
    detail.state = row.state || detail.state;
    detail.createdAt = row.createdAt || detail.createdAt;
    detail.runTime = row.runTime || detail.runTime;
    detail.image = row.image || detail.image;
    detail.isFromCompose = row.isFromCompose;
    if (detail.ports.length === 0) {
      detail.ports = row.ports;
    }
  }
  return detail;
}

export async function operateContainer(
  session: PanelSession,
  action: ContainerAction,
  name: string,
): Promise<void> {
  await postOrThrow<unknown>(session, '/containers/operate', {
    names: [name],
    operation: action,
  });
}

/**
 * Logs live on an SSE stream; the caller aborts the controller on leave and
 * passes `follow=true` for live tailing (contract §4).
 */
export function openContainerLogs(
  session: PanelSession,
  input: { name: string; tail: number; follow: boolean; signal: AbortSignal },
): Promise<AsyncGenerator<string>> {
  const query = [
    `container=${encodeURIComponent(input.name)}`,
    'since=all',
    `tail=${input.tail}`,
    `follow=${input.follow ? 'true' : 'false'}`,
    'timestamp=false',
  ].join('&');
  return session.openLogStream({
    path: `/containers/search/log?${query}`,
    signal: input.signal,
  });
}
