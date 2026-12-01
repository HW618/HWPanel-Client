import type { CronRecord, CronTask } from './types';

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
