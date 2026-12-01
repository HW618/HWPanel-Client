import type { CronBackupTarget, CronRecord, CronTask, CronTaskDetail, CronUrlItem } from './types';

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

/** Keep the whole object: updates must replay fields we do not model. */
export function parseCronTaskDetail(payload: unknown): CronTaskDetail | null {
  const raw = recordOf(payload);
  const id = numOf(raw.id);
  if (id <= 0) {
    return null;
  }
  return {
    dbName: textOf(raw.dbName),
    dbType: textOf(raw.dbType),
    downloadAccountID: numOf(raw.downloadAccountID),
    id,
    name: textOf(raw.name),
    raw: { ...raw },
    retainCopies: numOf(raw.retainCopies),
    retryTimes: numOf(raw.retryTimes),
    script: textOf(raw.script),
    sourceAccountIDs: textOf(raw.sourceAccountIDs),
    sourceDir: textOf(raw.sourceDir),
    spec: textOf(raw.spec),
    timeout: numOf(raw.timeout),
    type: textOf(raw.type),
    url: textOf(raw.url),
    urlItems: urlItemsOf(raw.urlItems),
    website: textOf(raw.website),
  };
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
