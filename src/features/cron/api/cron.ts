import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import { fetchContainers } from '@/features/containers/api/containers';

import {
  parseAppOptions,
  parseCronAlertChannels,
  parseCronRecords,
  parseCronTaskDetail,
  parseCronTasks,
  parseDatabaseOptions,
  parseStringList,
  parseWebsiteOptions,
} from './parse';
import type {
  CronAlertChannel,
  CronBackupOption,
  CronEntityOption,
  CronRecord,
  CronTask,
  CronTaskDetail,
  CronTaskDraft,
} from './types';

export const cronKeys = {
  list: (serverId: string) => [serverId, 'cron', 'list'] as const,
  log: (serverId: string, recordId: number) => [serverId, 'cron', 'log', recordId] as const,
  next: (serverId: string, spec: string) => [serverId, 'cron', 'next', spec] as const,
  records: (serverId: string, cronjobId: number) =>
    [serverId, 'cron', 'records', cronjobId] as const,
  detail: (serverId: string, taskId: number) => [serverId, 'cron', 'detail', taskId] as const,
  users: (serverId: string, containerName = '') =>
    [serverId, 'cron', 'users', containerName] as const,
  alerts: (serverId: string) => [serverId, 'cron', 'alerts'] as const,
  containers: (serverId: string) => [serverId, 'cron', 'containers'] as const,
  backups: (serverId: string) => [serverId, 'cron', 'backups'] as const,
  websites: (serverId: string) => [serverId, 'cron', 'options', 'websites'] as const,
  apps: (serverId: string) => [serverId, 'cron', 'options', 'apps'] as const,
  databases: (serverId: string, dbType: string) =>
    [serverId, 'cron', 'options', 'databases', dbType] as const,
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

export async function fetchCronTaskDetail(
  session: PanelSession,
  id: number,
): Promise<CronTaskDetail> {
  return parseCronTaskDetail(
    await requestOrThrow(session, {
      body: { id },
      method: 'POST',
      path: '/cronjobs/load/info',
    }),
  );
}

export async function fetchCronUsers(session: PanelSession, containerName = ''): Promise<string[]> {
  if (containerName.length > 0) {
    return parseStringList(
      await requestOrThrow(session, {
        body: { name: containerName },
        method: 'POST',
        path: '/containers/users',
      }),
    );
  }
  return parseStringList(
    await requestOrThrow(session, {
      method: 'GET',
      path: '/toolbox/device/users',
    }),
  );
}

export async function fetchCronContainerNames(session: PanelSession): Promise<string[]> {
  return (await fetchContainers(session)).map((container) => container.name);
}

export async function fetchCronAlertChannels(session: PanelSession): Promise<CronAlertChannel[]> {
  return parseCronAlertChannels(
    await requestOrThrow(session, {
      body: { excludeTypes: [] },
      method: 'POST',
      path: '/alert/config/info',
    }),
  );
}

export async function fetchCronBackupOptions(session: PanelSession): Promise<CronBackupOption[]> {
  const payload = await requestOrThrow<unknown>(session, {
    method: 'GET',
    path: '/backups/options',
  });
  if (!Array.isArray(payload)) {
    return [];
  }
  return payload.flatMap((raw) => {
    if (typeof raw !== 'object' || raw === null) {
      return [];
    }
    const item = raw as Record<string, unknown>;
    if (typeof item.id !== 'number' || !Number.isFinite(item.id)) {
      return [];
    }
    const type = typeof item.type === 'string' ? item.type : '';
    return [
      {
        id: item.id,
        name: typeof item.name === 'string' && item.name.length > 0 ? item.name : type,
        type,
      },
    ];
  });
}

export async function fetchCronWebsiteOptions(session: PanelSession): Promise<CronEntityOption[]> {
  return parseWebsiteOptions(
    await requestOrThrow(session, {
      body: {},
      method: 'POST',
      path: '/websites/options',
    }),
  );
}

export async function fetchCronAppOptions(session: PanelSession): Promise<CronEntityOption[]> {
  return parseAppOptions(
    await requestOrThrow(session, {
      method: 'GET',
      path: '/apps/installed/list',
    }),
  );
}

export async function fetchCronDatabaseOptions(
  session: PanelSession,
  dbType: string,
): Promise<CronEntityOption[]> {
  return parseDatabaseOptions(
    await requestOrThrow(session, {
      method: 'GET',
      path: `/databases/db/item/${encodeURIComponent(dbType)}`,
    }),
  );
}

function draftPayload(draft: CronTaskDraft): Record<string, unknown> {
  return {
    ...(draft.id == null ? {} : { id: draft.id }),
    alertCount: draft.alertCount,
    alertMethod: draft.alertMethods.join(','),
    alertTitle: draft.alertTitle,
    alertTriggerMode: draft.alertTriggerMode,
    appID: draft.appID,
    command: draft.command,
    containerName: draft.containerName,
    dbName: draft.dbName,
    dbType: draft.dbType,
    downloadAccountID: draft.downloadAccountID,
    executor: draft.executor,
    groupID: 0,
    ignoreErr: draft.ignoreErr,
    isDir: draft.isDir,
    name: draft.name.trim(),
    retainCopies: draft.retainCopies,
    retryTimes: draft.retryTimes,
    scopes: draft.scopes,
    script: draft.script,
    scriptID: draft.scriptID,
    scriptMode: draft.scriptMode,
    snapshotRule: {
      ignoreAppIDs: draft.snapshotIgnoreAppIDs,
      withImage: draft.snapshotWithImage,
    },
    sourceAccountIDs: draft.sourceAccountIDs,
    sourceDir: draft.sourceDir,
    spec: draft.spec.trim(),
    specCustom: true,
    timeout: draft.timeout,
    type: draft.type,
    url: draft.urlItems.map((item) => item.url).join(','),
    urlItems: draft.urlItems,
    user: draft.user,
    website: draft.website,
  };
}

export async function createCronTask(session: PanelSession, draft: CronTaskDraft): Promise<void> {
  await requestOrThrow(session, {
    body: draftPayload(draft),
    method: 'POST',
    path: '/cronjobs',
  });
}

export async function updateCronTask(session: PanelSession, draft: CronTaskDraft): Promise<void> {
  await requestOrThrow(session, {
    body: draftPayload(draft),
    method: 'POST',
    path: '/cronjobs/update',
  });
}
