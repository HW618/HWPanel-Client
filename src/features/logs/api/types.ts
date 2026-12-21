/** Read-only log sources (contracts/api/logs.md). */

export type LogSourceId =
  | 'panel-ops'
  | 'panel-login'
  | 'runtime-core'
  | 'runtime-agent'
  | 'host'
  | 'ssh-login'
  | 'site-errors'
  | 'site-access';

export type SiteLogType = 'access.log' | 'error.log';

export type SshLogStatus = 'All' | 'Success' | 'Failed';

export interface PanelOperationLog {
  id: number;
  source: string;
  user: string;
  ip: string;
  path: string;
  method: string;
  status: string;
  /** Localized detail; the parser keeps `detailZH` first, then `detailEN`. */
  detail: string;
  createdAt: string;
}

export interface PanelLoginLog {
  id: number;
  user: string;
  ip: string;
  agent: string;
  status: string;
  createdAt: string;
}

export interface SshLoginLog {
  id: string;
  user: string;
  address: string;
  area: string;
  authMode: string;
  port: string;
  status: string;
  /** Display time (`dateStr`), e.g. `2026 Dec 2 00:11:57`. */
  date: string;
  /** Raw panel `date` (ISO) used for time-window filters; empty when absent. */
  dateIso: string;
}

export interface PanelLogPage<T> {
  items: T[];
  total: number;
}

export interface SystemLogItem {
  time: string;
  priority: string;
  service: string;
  message: string;
}

export interface SystemLogPage {
  source: string;
  items: SystemLogItem[];
  hasMore: boolean;
  nextCursor: string;
}

export interface SystemLogStatus {
  source: string;
  version: string;
  keywordFilterSupported: boolean;
  message: string;
}

export interface SiteLogPage {
  enable: boolean;
  end: boolean;
  content: string;
  path: string;
}
