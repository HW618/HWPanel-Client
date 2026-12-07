import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import {
  parseContainerOptions,
  parseCronRecords,
  parseCronTaskDetail,
  parseCronTasks,
  parseStringList,
} from './parse';
import type { CronContainerOption, CronRecord, CronTask, CronTaskDetail } from './types';

export const cronKeys = {
  list: (serverId: string) => [serverId, 'cron', 'list'] as const,
  log: (serverId: string, recordId: number) => [serverId, 'cron', 'log', recordId] as const,
  next: (serverId: string, spec: string) => [serverId, 'cron', 'next', spec] as const,
  records: (serverId: string, cronjobId: number) =>
    [serverId, 'cron', 'records', cronjobId] as const,
  detail: (serverId: string, cronjobId: number) => [serverId, 'cron', 'detail', cronjobId] as const,
  alertChannels: (serverId: string) => [serverId, 'cron', 'alert-channels'] as const,
  deviceUsers: (serverId: string) => [serverId, 'cron', 'device-users'] as const,
  containers: (serverId: string) => [serverId, 'cron', 'containers'] as const,
  containerUsers: (serverId: string, name: string) =>
    [serverId, 'cron', 'container-users', name] as const,
};

async function requestOrThrow<T>(
  session: PanelSession,
  request: Parameters<PanelSession['request']>[0],
): Promise<T> {
  const outcome = await session.request<T>(request);
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return outcome.data;
}

export async function fetchCronTasks(session: PanelSession, info = ''): Promise<CronTask[]> {
  return parseCronTasks(
    await requestOrThrow(session, {
      body: {
        groupIDs: [],
        info,
        order: 'descending',
        orderBy: 'createdAt',
        page: 1,
        pageSize: 100,
      },
      method: 'POST',
      path: '/cronjobs/search',
    }),
  );
}

export async function setCronEnabled(
  session: PanelSession,
  id: number,
  enabled: boolean,
): Promise<void> {
  await requestOrThrow(session, {
    body: { id, status: enabled ? 'Enable' : 'Disable' },
    method: 'POST',
    path: '/cronjobs/status',
  });
}

export async function runCronTask(session: PanelSession, id: number): Promise<void> {
  await requestOrThrow(session, {
    body: { id },
    method: 'POST',
    path: '/cronjobs/handle',
  });
}

/** `recordId`, not the cronjob id — `/cronjobs/stop` cancels one execution. */
export async function stopCronRecord(session: PanelSession, recordId: number): Promise<void> {
  await requestOrThrow(session, {
    body: { id: recordId },
    method: 'POST',
    path: '/cronjobs/stop',
  });
}

export async function deleteCronTask(session: PanelSession, id: number): Promise<void> {
  await requestOrThrow(session, {
    body: { cleanData: false, cleanRemoteData: false, ids: [id] },
    method: 'POST',
    path: '/cronjobs/del',
  });
}

export const CRON_RECORD_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export interface RecordWindow {
  startTime: string;
  endTime: string;
}

export function createRecentRecordWindow(now: Date = new Date()): RecordWindow {
  const start = new Date(now.getTime() - CRON_RECORD_WINDOW_MS);
  return { endTime: now.toISOString(), startTime: start.toISOString() };
}

export async function fetchCronRecords(
  session: PanelSession,
  cronjobId: number,
  window: RecordWindow = createRecentRecordWindow(),
): Promise<CronRecord[]> {
  return parseCronRecords(
    await requestOrThrow(session, {
      body: {
        cronjobID: cronjobId,
        endTime: window.endTime,
        page: 1,
        pageSize: 50,
        startTime: window.startTime,
        status: '',
      },
      method: 'POST',
      path: '/cronjobs/search/records',
    }),
  );
}

/** The panel returns the log file content as a plain string. */
export async function fetchCronRecordLog(session: PanelSession, recordId: number): Promise<string> {
  const data = await requestOrThrow<unknown>(session, {
    body: { id: recordId },
    method: 'POST',
    path: '/cronjobs/records/log',
  });
  return typeof data === 'string' ? data : '';
}

export async function fetchNextRuns(session: PanelSession, spec: string): Promise<string[]> {
  const data = await requestOrThrow<unknown>(session, {
    body: { spec },
    method: 'POST',
    path: '/cronjobs/next',
  });
  return Array.isArray(data) ? data.filter((item): item is string => typeof item === 'string') : [];
}

/** Full task object; its `raw` is replayed on update so unknown fields survive. */
export async function fetchCronTaskDetail(
  session: PanelSession,
  id: number,
): Promise<CronTaskDetail | null> {
  return parseCronTaskDetail(
    await requestOrThrow(session, { body: { id }, method: 'POST', path: '/cronjobs/load/info' }),
  );
}

/** The panel has no schedule-only endpoint: always send the full object. */
export async function updateCronTask(
  session: PanelSession,
  body: Record<string, unknown>,
): Promise<void> {
  await requestOrThrow(session, { body, method: 'POST', path: '/cronjobs/update' });
}

export async function createCronTask(
  session: PanelSession,
  body: Record<string, unknown>,
): Promise<void> {
  await requestOrThrow(session, { body, method: 'POST', path: '/cronjobs' });
}

/** Shell execution users on the host (`GET /toolbox/device/users`, verified). */
export async function fetchDeviceUsers(session: PanelSession): Promise<string[]> {
  return parseStringList(
    await requestOrThrow(session, { method: 'GET', path: '/toolbox/device/users' }),
  );
}

/** Host and exited containers alike, matching the panel's own selector. */
export async function fetchCronContainers(session: PanelSession): Promise<CronContainerOption[]> {
  return parseContainerOptions(
    await requestOrThrow(session, { body: {}, method: 'POST', path: '/containers/list' }),
  );
}

/** Users inside one container; the panel returns null for a stopped container. */
export async function fetchContainerUsers(session: PanelSession, name: string): Promise<string[]> {
  return parseStringList(
    await requestOrThrow(session, {
      body: { name },
      method: 'POST',
      path: '/containers/users',
    }),
  );
}
