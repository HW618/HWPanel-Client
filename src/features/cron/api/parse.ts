import type {
  CronAlertChannel,
  CronAlertTrigger,
  CronEntityOption,
  CronRecord,
  CronTask,
  CronTaskDetail,
  CronType,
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
    return {
      enabled: textOf(item.status) === 'Enable',
      id: numOf(item.id),
      lastRecordStatus,
      lastRecordTime: lastRecordTime === '-' ? '' : lastRecordTime,
      name: textOf(item.name),
      running: lastRecordStatus === 'Waiting' || lastRecordStatus === 'Running',
      spec: textOf(item.spec),
      status: textOf(item.status),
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
      startTime: textOf(item.startTime),
      status: textOf(item.status),
      taskId: textOf(item.taskID),
    };
  });
}

const CRON_TYPES: readonly CronType[] = [
  'shell',
  'app',
  'website',
  'database',
  'directory',
  'log',
  'curl',
  'cutWebsiteLog',
  'clean',
  'snapshot',
  'ntp',
  'syncIpGroup',
  'cleanLog',
];

function cronTypeOf(value: unknown): CronType {
  return CRON_TYPES.includes(value as CronType) ? (value as CronType) : 'shell';
}

function triggerOf(value: unknown): CronAlertTrigger {
  return value === 'success' || value === 'both' || value === 'failed' ? value : 'failed';
}

function boolOf(value: unknown): boolean {
  return value === true;
}

export function parseCronTaskDetail(payload: unknown): CronTaskDetail {
  const item = recordOf(payload);
  const snapshot = recordOf(item.snapshotRule);
  return {
    alertCount: numOf(item.alertCount),
    alertMethods: textOf(item.alertMethod).split(',').filter(Boolean),
    alertTitle: textOf(item.alertTitle),
    alertTriggerMode: triggerOf(item.alertTriggerMode),
    appID: textOf(item.appID),
    command: textOf(item.command),
    containerName: textOf(item.containerName),
    dbName: textOf(item.dbName),
    dbType: textOf(item.dbType) || 'mysql',
    downloadAccountID: numOf(item.downloadAccountID),
    executor: textOf(item.executor),
    id: numOf(item.id),
    ignoreErr: boolOf(item.ignoreErr),
    isDir: boolOf(item.isDir),
    name: textOf(item.name),
    retainCopies: numOf(item.retainCopies) || 7,
    retryTimes: numOf(item.retryTimes),
    scopes: Array.isArray(item.scopes)
      ? item.scopes.filter((scope): scope is string => typeof scope === 'string')
      : [],
    script: textOf(item.script),
    scriptID: numOf(item.scriptID),
    scriptMode: textOf(item.scriptMode) === 'path' ? 'path' : 'input',
    snapshotIgnoreAppIDs: Array.isArray(snapshot.ignoreAppIDs)
      ? snapshot.ignoreAppIDs.filter(
          (appID): appID is number => typeof appID === 'number' && Number.isFinite(appID),
        )
      : [],
    snapshotWithImage: boolOf(snapshot.withImage),
    sourceAccountIDs: textOf(item.sourceAccountIDs),
    sourceDir: textOf(item.sourceDir),
    spec: textOf(item.spec),
    specCustom: boolOf(item.specCustom),
    timeout: numOf(item.timeout) || 3600,
    type: cronTypeOf(item.type),
    urlItems: Array.isArray(item.urlItems)
      ? item.urlItems.map((raw) => {
          const url = recordOf(raw);
          return { header: textOf(url.header), url: textOf(url.url) };
        })
      : textOf(item.url)
          .split(',')
          .filter(Boolean)
          .map((url) => ({ header: '', url })),
    user: textOf(item.user),
    website: textOf(item.website),
  };
}

export function parseStringList(payload: unknown): string[] {
  return Array.isArray(payload)
    ? payload.filter((item): item is string => typeof item === 'string' && item.length > 0)
    : [];
}

export function parseCronAlertChannels(payload: unknown): CronAlertChannel[] {
  return Array.isArray(payload)
    ? payload.map((raw, index) => {
        const item = recordOf(raw);
        const type = textOf(item.type);
        const name = textOf(item.name);
        return {
          id: numOf(item.id) || index + 1,
          name: name || type,
          type,
        };
      })
    : [];
}

function optionIdOf(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return String(value);
  }
  return typeof value === 'string' ? value.trim() : '';
}

function parseEntityOptions(
  payload: unknown,
  labelOf: (item: UnknownRecord) => string,
  metaOf: (item: UnknownRecord) => string,
): CronEntityOption[] {
  if (!Array.isArray(payload)) {
    return [];
  }
  return payload.flatMap((raw) => {
    const item = recordOf(raw);
    const id = optionIdOf(item.id);
    if (id.length === 0) {
      return [];
    }
    const meta = metaOf(item).trim();
    return [
      {
        id,
        label: labelOf(item).trim() || meta || `#${id}`,
        meta,
      },
    ];
  });
}

export function parseWebsiteOptions(payload: unknown): CronEntityOption[] {
  return parseEntityOptions(
    payload,
    (item) => textOf(item.primaryDomain),
    (item) => textOf(item.alias),
  );
}

export function parseAppOptions(payload: unknown): CronEntityOption[] {
  return parseEntityOptions(
    payload,
    (item) => textOf(item.name),
    (item) => textOf(item.key),
  );
}

export function parseDatabaseOptions(payload: unknown): CronEntityOption[] {
  return parseEntityOptions(
    payload,
    (item) => textOf(item.name),
    (item) => textOf(item.from),
  );
}
