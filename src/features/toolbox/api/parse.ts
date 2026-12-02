import type { CleanCategory, CleanData, CleanNode, Fail2banBase, SshInfo, SshLog } from './types';

type UnknownRecord = Record<string, unknown>;

const CLEAN_CATEGORIES: readonly CleanCategory[] = [
  'systemClean',
  'backupClean',
  'containerClean',
  'uploadClean',
  'downloadClean',
  'systemLogClean',
];

function recordOf(value: unknown): UnknownRecord {
  return typeof value === 'object' && value !== null ? (value as UnknownRecord) : {};
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function numOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function boolOf(value: unknown): boolean {
  return value === true;
}

function itemsOf(payload: unknown): unknown[] {
  const items = recordOf(payload).items;
  return Array.isArray(items) ? items : [];
}

function parseCleanNode(raw: unknown, path: string): CleanNode | null {
  const item = recordOf(raw);
  const id = textOf(item.id) || `${path}.${textOf(item.name) || textOf(item.type)}`;
  const label = textOf(item.label) || textOf(item.name);
  if (label.length === 0 && id.length === 0) {
    return null;
  }
  const children = Array.isArray(item.children)
    ? item.children
        .map((child, index) => parseCleanNode(child, `${id}.${index}`))
        .filter((child): child is CleanNode => child != null)
    : [];
  return {
    canDelete: boolOf(item.canDelete),
    children,
    id,
    isCheck: false,
    isRecommend: boolOf(item.isRecommend),
    label,
    name: textOf(item.name),
    size: numOf(item.size),
    type: textOf(item.type),
  };
}

export function parseCleanData(payload: unknown): CleanData {
  const record = recordOf(payload);
  const result = {} as CleanData;
  for (const category of CLEAN_CATEGORIES) {
    const items = Array.isArray(record[category]) ? record[category] : [];
    result[category] = items
      .map((item, index) => parseCleanNode(item, `${category}.${index}`))
      .filter((item): item is CleanNode => item != null);
  }
  return result;
}

export function parseSshInfo(payload: unknown): SshInfo {
  const item = recordOf(payload);
  return {
    autoStart: boolOf(item.autoStart),
    currentUser: textOf(item.currentUser),
    isActive: boolOf(item.isActive),
    isExist: boolOf(item.isExist),
    listenAddress: textOf(item.listenAddress),
    message: textOf(item.message),
    passwordAuthentication: textOf(item.passwordAuthentication),
    permitRootLogin: textOf(item.permitRootLogin),
    port: textOf(item.port),
    pubkeyAuthentication: textOf(item.pubkeyAuthentication),
    useDNS: textOf(item.useDNS),
  };
}

export function parseSshLogs(payload: unknown): SshLog[] {
  return itemsOf(payload).map((raw, index) => {
    const item = recordOf(raw);
    return {
      address: textOf(item.address),
      area: textOf(item.area),
      authMode: textOf(item.authMode),
      date: textOf(item.date),
      id: textOf(item.id) || `${textOf(item.date)}-${textOf(item.address)}-${index}`,
      message: textOf(item.message),
      port: textOf(item.port),
      status: textOf(item.status),
      user: textOf(item.user),
    };
  });
}

export function parseFail2banBase(payload: unknown): Fail2banBase {
  const item = recordOf(payload);
  return {
    banAction: textOf(item.banAction),
    banTime: textOf(item.banTime),
    findTime: textOf(item.findTime),
    isActive: boolOf(item.isActive),
    isEnable: boolOf(item.isEnable),
    isExist: boolOf(item.isExist),
    logPath: textOf(item.logPath),
    maxRetry: numOf(item.maxRetry),
    port: numOf(item.port),
    version: textOf(item.version),
  };
}

export function parseIpList(payload: unknown): string[] {
  return Array.isArray(payload)
    ? payload.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
}
