import type {
  PanelLoginLog,
  PanelLogPage,
  PanelOperationLog,
  SiteLogPage,
  SshLoginLog,
  SystemLogItem,
  SystemLogPage,
  SystemLogStatus,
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

function pageOf<T>(raw: unknown, map: (record: UnknownRecord) => T): PanelLogPage<T> {
  const payload = recordOf(raw);
  return { items: itemsOf(payload).map((item) => map(recordOf(item))), total: numOf(payload.total) };
}

/**
 * Operation logs carry both `detailZH` and `detailEN`; keep one localized
 * detail and never the credential metadata (`apiKeyID`, `userAgent`, …).
 */
export function parseOperationLogs(payload: unknown): PanelLogPage<PanelOperationLog> {
  return pageOf(payload, (item) => ({
    createdAt: textOf(item.createdAt),
    detail: textOf(item.detailZH) || textOf(item.detailEN),
    id: numOf(item.id),
    ip: textOf(item.ip),
    method: textOf(item.method),
    path: textOf(item.path),
    source: textOf(item.source),
    status: textOf(item.status),
    user: textOf(item.user),
  }));
}

export function parseLoginLogs(payload: unknown): PanelLogPage<PanelLoginLog> {
  return pageOf(payload, (item) => ({
    agent: textOf(item.agent),
    createdAt: textOf(item.createdAt),
    id: numOf(item.id),
    ip: textOf(item.ip),
    status: textOf(item.status),
    user: textOf(item.user),
  }));
}

export function parseSshLoginLogs(payload: unknown): PanelLogPage<SshLoginLog> {
  return pageOf(payload, (item) => ({
    address: textOf(item.address),
    area: textOf(item.area),
    authMode: textOf(item.authMode),
    date: textOf(item.dateStr) || textOf(item.date),
    dateIso: textOf(item.date),
    id: String(item.id ?? textOf(item.dateStr)),
    port: textOf(item.port),
    status: textOf(item.status),
    user: textOf(item.user),
  }));
}

/** Drops `raw`, which can contain command lines and environment variables. */
export function parseSystemLogItems(payload: unknown): SystemLogItem[] {
  return itemsOf(payload).map((raw) => {
    const item = recordOf(raw);
    return {
      message: textOf(item.message),
      priority: textOf(item.priority),
      service: textOf(item.service),
      time: textOf(item.time),
    };
  });
}

export function parseSystemLogPage(payload: unknown): SystemLogPage {
  const data = recordOf(payload);
  return {
    hasMore: data.hasMore === true,
    items: parseSystemLogItems(data),
    nextCursor: textOf(data.nextCursor),
    source: textOf(data.source),
  };
}

export function parseSystemLogStatus(payload: unknown): SystemLogStatus {
  const data = recordOf(payload);
  return {
    keywordFilterSupported: data.keywordFilterSupported === true,
    message: textOf(data.message),
    source: textOf(data.source),
    version: textOf(data.version),
  };
}

export function parseSiteLogPage(payload: unknown): SiteLogPage {
  const data = recordOf(payload);
  return {
    content: textOf(data.content),
    enable: data.enable === true,
    end: data.end === true,
    path: textOf(data.path),
  };
}

export function parseStringList(payload: unknown): string[] {
  return Array.isArray(payload) ? payload.filter((item): item is string => typeof item === 'string') : [];
}
