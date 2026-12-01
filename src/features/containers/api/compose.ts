import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import type { ComposeSummary } from './types';

export const composeKeys = {
  list: (serverId: string) => [serverId, 'compose', 'list'] as const,
  detail: (serverId: string, name: string) => [serverId, 'compose', 'detail', name] as const,
  yaml: (serverId: string, path: string) => [serverId, 'compose', 'yaml', path] as const,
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
      env: textOf(item.env),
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

/** YAML body is read through the files API; `compose/env` only reads `.env`. */
export async function fetchComposeYaml(session: PanelSession, path: string): Promise<string> {
  const outcome = await session.request<unknown>({
    body: { path },
    method: 'POST',
    path: '/files/content',
  });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  const content = recordOf(outcome.data).content;
  return typeof content === 'string' ? content : '';
}

export interface SaveComposeInput {
  name: string;
  /** Every compose file of the project; the panel runs `compose up` on this list. */
  paths: readonly string[];
  /** The file being edited; the panel writes `content` here. */
  detailPath: string;
  content: string;
  env: string;
  forcePull?: boolean;
}

/** Save + (optional, server-side) rebuild; long request, 10-minute timeout. */
export async function saveComposeYaml(
  session: PanelSession,
  input: SaveComposeInput,
): Promise<void> {
  // v2.5.1 源码核实：`detailPath` 是要写入的单个文件，`path` 传给 `compose up`，
  // 多文件项目必须是逗号分隔的全部文件，否则 `up` 会丢掉其它文件。
  const path = input.paths.join(',');
  const outcome = await session.request<unknown>({
    body: {
      content: input.content,
      detailPath: input.detailPath,
      env: input.env,
      forcePull: input.forcePull === true,
      name: input.name,
      path,
    },
    method: 'POST',
    path: '/containers/compose/update',
    timeoutMs: 600_000,
  });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
}

export type ComposeOperation = 'up' | 'start' | 'stop' | 'restart' | 'down' | 'delete' | 'rebuild';

export interface ComposeOperateInput {
  name: string;
  path: string;
  operation: ComposeOperation;
  withFile?: boolean;
  force?: boolean;
}

export async function operateCompose(
  session: PanelSession,
  input: ComposeOperateInput,
): Promise<void> {
  const body: Record<string, unknown> = {
    name: input.name,
    operation: input.operation,
    path: input.path,
    withFile: input.withFile ?? true,
  };
  if (input.force != null) {
    body.force = input.force;
  }

  const longRunning = input.operation === 'rebuild' || input.operation === 'up';
  const outcome = await session.request<unknown>({
    body,
    method: 'POST',
    path: '/containers/compose/operate',
    ...(longRunning ? { timeoutMs: 600_000 } : {}),
  });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
}

export function openComposeLogs(
  session: PanelSession,
  input: { path: string; tail: number; follow: boolean; signal: AbortSignal },
): Promise<AsyncGenerator<string>> {
  const query = [
    `compose=${encodeURIComponent(input.path)}`,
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
