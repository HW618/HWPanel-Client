import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import type { TaskReadResult, TaskReader } from '../taskStream';

type UnknownRecord = Record<string, unknown>;

function recordOf(value: unknown): UnknownRecord {
  return typeof value === 'object' && value !== null ? (value as UnknownRecord) : {};
}

/** One incremental read; `latest: true` returns the tail page of the task log. */
export async function readTaskLog(session: PanelSession, taskId: string): Promise<TaskReadResult> {
  const outcome = await session.request<unknown>({
    body: { latest: true, page: 1, pageSize: 500, taskID: taskId },
    method: 'POST',
    path: '/logs/tasks/read',
    timeoutMs: 40_000,
  });

  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }

  const data = recordOf(outcome.data);
  return {
    lines: Array.isArray(data.lines)
      ? data.lines.filter((line): line is string => typeof line === 'string')
      : [],
    taskStatus: typeof data.taskStatus === 'string' ? data.taskStatus : '',
    totalLines: typeof data.totalLines === 'number' ? data.totalLines : 0,
  };
}

export function createSessionTaskReader(session: PanelSession): TaskReader {
  return (taskId) => readTaskLog(session, taskId);
}
