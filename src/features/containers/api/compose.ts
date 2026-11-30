import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import type { ComposeSummary } from './types';

export const composeKeys = {
  list: (serverId: string) => [serverId, 'compose', 'list'] as const,
  detail: (serverId: string, name: string) => [serverId, 'compose', 'detail', name] as const,
};

type UnknownRecord = Record<string, unknown>;

function recordOf(value: unknown): UnknownRecord {
  return typeof value === 'object' && value !== null ? (value as UnknownRecord) : {};
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function numOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function parseComposeItems(payload: unknown): ComposeSummary[] {
  const items = recordOf(payload).items;
  if (!Array.isArray(items)) {
    return [];
  }

  return items.map((raw) => {
    const item = recordOf(raw);
    const pathText = textOf(item.path);
    const paths = pathText
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value.length > 0);
    const containers = Array.isArray(item.containers)
      ? item.containers.map((entry) => {
          const container = recordOf(entry);
          return { name: textOf(container.name), state: textOf(container.state) };
        })
      : [];

    return {
      configFile: textOf(item.configFile) || (paths[0] ?? ''),
      containers,
      name: textOf(item.name),
      path: paths[0] ?? '',
      paths,
      running: numOf(item.runningCount),
      total: numOf(item.containerCount),
      updatedAt: textOf(item.createdAt),
      workdir: textOf(item.workdir),
    };
  });
}

export async function fetchComposeList(session: PanelSession): Promise<ComposeSummary[]> {
  const outcome = await session.request<unknown>({
    body: { page: 1, pageSize: 100 },
    method: 'POST',
    path: '/containers/compose/search',
  });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return parseComposeItems(outcome.data);
}
