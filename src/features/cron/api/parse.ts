import type {
  CronAlertChannel,
  CronAlertTriggerMode,
  CronBackupTarget,
  CronContainerOption,
  CronRecord,
  CronTask,
  CronTaskDetail,
  CronUrlItem,
} from './types';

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

function itemsOf(payload: unknown): unknown[] {
  const items = recordOf(payload).items;
  return Array.isArray(items) ? items : [];
}

export function parseCronTasks(payload: unknown): CronTask[] {
  return itemsOf(payload).map((raw) => {
    const item = recordOf(raw);
    const lastRecordStatus = textOf(item.lastRecordStatus);
    const lastRecordTime = textOf(item.lastRecordTime);
    const website = textOf(item.website);
    const dbType = textOf(item.dbType);
    const dbName = textOf(item.dbName);
    const sourceDir = textOf(item.sourceDir);
    const url = textOf(item.url);
    const target =
      website.length > 0
        ? website
        : dbName.length > 0
          ? `${dbType} / ${dbName}`
          : sourceDir.length > 0
            ? sourceDir
            : url;
    return {
      enabled: textOf(item.status) === 'Enable',
      id: numOf(item.id),
      lastRecordStatus,
      lastRecordTime: lastRecordTime === '-' ? '' : lastRecordTime,
      name: textOf(item.name),
      running: lastRecordStatus === 'Waiting' || lastRecordStatus === 'Running',
      spec: textOf(item.spec),
      status: textOf(item.status),
      target,
      type: textOf(item.type),
    };
  });
}

export function parseCronRecords(payload: unknown): CronRecord[] {
  return itemsOf(payload).map((raw) => {
    const item = recordOf(raw);
    return {
      id: numOf(item.id),
      intervalMs: numOf(item.interval),
      message: textOf(item.message),
      result: textOf(item.records),
      startTime: textOf(item.startTime),
      status: textOf(item.status),
      targetPath: textOf(item.targetPath),
      taskId: textOf(item.taskID),
    };
  });
}

function urlItemsOf(value: unknown): CronUrlItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((raw) => {
    const item = recordOf(raw);
    return { header: textOf(item.header), url: textOf(item.url) };
  });
}

function scopesOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function alertTriggerModeOf(value: unknown): CronAlertTriggerMode {
  return value === 'success' || value === 'both' ? value : 'failed';
}

/** Keep the whole object: updates must replay fields we do not model. */
export function parseCronTaskDetail(payload: unknown): CronTaskDetail | null {
  const raw = recordOf(payload);
  const id = numOf(raw.id);
  if (id <= 0) {
    return null;
  }
  return {
    alertCount: numOf(raw.alertCount),
    alertMethod: textOf(raw.alertMethod),
    alertTitle: textOf(raw.alertTitle),
    alertTriggerMode: alertTriggerModeOf(raw.alertTriggerMode),
    command: textOf(raw.command),
    containerName: textOf(raw.containerName),
    dbName: textOf(raw.dbName),
    dbType: textOf(raw.dbType),
    downloadAccountID: numOf(raw.downloadAccountID),
    executor: textOf(raw.executor),
    id,
    name: textOf(raw.name),
    raw: { ...raw },
    retainCopies: numOf(raw.retainCopies),
    retryTimes: numOf(raw.retryTimes),
    scopes: scopesOf(raw.scopes),
    script: textOf(raw.script),
    scriptMode: textOf(raw.scriptMode),
    sourceAccountIDs: textOf(raw.sourceAccountIDs),
    sourceDir: textOf(raw.sourceDir),
    spec: textOf(raw.spec),
    timeout: numOf(raw.timeout),
    type: textOf(raw.type),
    url: textOf(raw.url),
    urlItems: urlItemsOf(raw.urlItems),
    user: textOf(raw.user),
    website: textOf(raw.website),
  };
}

/** Enabled, non-common channels from `POST /alert/config/info`. */
export function parseCronAlertChannels(payload: unknown): CronAlertChannel[] {
  if (!Array.isArray(payload)) {
    return [];
  }
  return payload.flatMap((raw) => {
    const item = recordOf(raw);
    const id = numOf(item.id);
    const type = textOf(item.type);
    if (id <= 0 || type.length === 0 || type === 'common' || textOf(item.status) !== 'Enable') {
      return [];
    }
    return [{ id, title: textOf(item.title), type }];
  });
}

/** `GET /toolbox/device/users` and `POST /containers/users` return string arrays. */
export function parseStringList(payload: unknown): string[] {
  return Array.isArray(payload)
    ? payload.filter((item): item is string => typeof item === 'string')
    : [];
}

/** `POST /containers/list` → picker options; exited containers are listed too. */
export function parseContainerOptions(payload: unknown): CronContainerOption[] {
  if (!Array.isArray(payload)) {
    return [];
  }
  return payload.flatMap((raw) => {
    const item = recordOf(raw);
    const name = textOf(item.name);
    return name.length === 0 ? [] : [{ name, state: textOf(item.state) }];
  });
}

export function parseBackupTargets(payload: unknown): CronBackupTarget[] {
  return itemsOf(payload).map((raw) => {
    const item = recordOf(raw);
    return {
      backupPath: textOf(item.backupPath),
      id: numOf(item.id),
      name: textOf(item.name),
      type: textOf(item.type),
    };
  });
}
