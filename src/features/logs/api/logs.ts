import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import {
  parseLoginLogs,
  parseOperationLogs,
  parseSiteLogPage,
  parseSshLoginLogs,
  parseStringList,
  parseSystemLogPage,
  parseSystemLogStatus,
} from './parse';
import type {
  PanelLoginLog,
  PanelLogPage,
  PanelOperationLog,
  SiteLogPage,
  SiteLogType,
  SshLogStatus,
  SshLoginLog,
  SystemLogPage,
  SystemLogStatus,
} from './types';

/** Read-only logs (contracts/api/logs.md). Every write/clean endpoint is absent. */
export const logKeys = {
  operation: (serverId: string, page: number, pageSize: number) =>
    [serverId, 'logs', 'operation', page, pageSize] as const,
  login: (serverId: string, page: number, pageSize: number) =>
    [serverId, 'logs', 'login', page, pageSize] as const,
  sshLogin: (serverId: string, page: number, pageSize: number, status: SshLogStatus) =>
    [serverId, 'logs', 'ssh', page, pageSize, status] as const,
  system: (serverId: string, service: string | undefined, cursor: string | undefined) =>
    [serverId, 'logs', 'system', service ?? 'all', cursor ?? 'first'] as const,
  systemServices: (serverId: string) => [serverId, 'logs', 'system', 'services'] as const,
  systemStatus: (serverId: string) => [serverId, 'logs', 'system', 'status'] as const,
  cache: (serverId: string, kind: 'center' | 'site', id: string) =>
    [serverId, 'logs', 'cache', kind, id] as const,
  site: (serverId: string, siteId: number, logType: SiteLogType, page: number, pageSize: number) =>
    [serverId, 'logs', 'site', siteId, logType, page, pageSize] as const,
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

const PAGE_SIZE = 20;

export async function fetchOperationLogs(
  session: PanelSession,
  page = 1,
  pageSize = PAGE_SIZE,
): Promise<PanelLogPage<PanelOperationLog>> {
  return parseOperationLogs(
    await requestOrThrow(session, {
      body: { page, pageSize },
      method: 'POST',
      path: '/core/logs/operation',
    }),
  );
}

export async function fetchLoginLogs(
  session: PanelSession,
  page = 1,
  pageSize = PAGE_SIZE,
): Promise<PanelLogPage<PanelLoginLog>> {
  return parseLoginLogs(
    await requestOrThrow(session, {
      body: { page, pageSize },
      method: 'POST',
      path: '/core/logs/login',
    }),
  );
}

export async function fetchSshLoginLogs(
  session: PanelSession,
  options: { page?: number; pageSize?: number; status?: SshLogStatus } = {},
): Promise<PanelLogPage<SshLoginLog>> {
  const { page = 1, pageSize = PAGE_SIZE, status = 'All' } = options;
  return parseSshLoginLogs(
    await requestOrThrow(session, {
      body: { Status: status, page, pageSize },
      method: 'POST',
      path: '/hosts/ssh/log',
    }),
  );
}

export async function fetchSystemLogStatus(session: PanelSession): Promise<SystemLogStatus> {
  return parseSystemLogStatus(
    await requestOrThrow(session, { method: 'GET', path: '/logs/system/status' }),
  );
}

export async function fetchSystemLogServices(session: PanelSession): Promise<string[]> {
  return parseStringList(
    await requestOrThrow(session, { method: 'GET', path: '/logs/system/services' }),
  );
}

export async function fetchSystemLogPage(
  session: PanelSession,
  options: { cursor?: string; pageSize?: number; service?: string } = {},
): Promise<SystemLogPage> {
  const { cursor, pageSize = 100, service } = options;
  const body: Record<string, unknown> = { pageSize };
  if (cursor != null && cursor.length > 0) {
    body.cursor = cursor;
  }
  if (service != null && service.length > 0) {
    body.service = service;
  }
  return parseSystemLogPage(
    await requestOrThrow(session, {
      body,
      method: 'POST',
      path: '/logs/system/read',
    }),
  );
}

export async function fetchSiteLogPage(
  session: PanelSession,
  options: {
    logType: SiteLogType;
    page?: number;
    pageSize?: number;
    siteId: number;
  },
): Promise<SiteLogPage> {
  const { logType, page = 1, pageSize = 500, siteId } = options;
  return parseSiteLogPage(
    await requestOrThrow(session, {
      body: { id: siteId, logType, page, pageSize },
      method: 'POST',
      path: '/websites/log/search',
    }),
  );
}
