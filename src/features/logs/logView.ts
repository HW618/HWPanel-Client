import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { splitLogLines } from '@/core/logs/filter';

import type {
  PanelLoginLog,
  PanelOperationLog,
  SiteLogPage,
  SshLoginLog,
  SystemLogItem,
  SystemLogStatus,
} from './api/types';

/** The five restricted states must stay distinguishable (M2 acceptance). */
export type LogViewState =
  | 'loading'
  | 'ready'
  | 'empty'
  | 'not-collected'
  | 'no-permission'
  | 'unsupported'
  | 'unknown';

export function stateFromError(error: unknown): LogViewState {
  if (error instanceof PanelRequestError) {
    if (error.panelError.kind === 'permission') {
      return 'no-permission';
    }
    if (error.panelError.kind === 'unsupported') {
      return 'unsupported';
    }
  }
  return 'unknown';
}

export function siteLogState(page: SiteLogPage | undefined, lineCount: number): LogViewState {
  if (page == null) {
    return 'loading';
  }
  if (!page.enable) {
    return 'not-collected';
  }
  return lineCount === 0 ? 'empty' : 'ready';
}

export function systemLogState(
  status: SystemLogStatus | undefined,
  lineCount: number,
): LogViewState {
  if (status == null) {
    return 'loading';
  }
  if (status.source.length === 0 || status.message.length > 0) {
    return 'not-collected';
  }
  return lineCount === 0 ? 'empty' : 'ready';
}

function shortTime(iso: string): string {
  const normalized = iso.replace('T', ' ');
  return normalized.length >= 19 ? normalized.slice(0, 19) : normalized;
}

export function formatOperationLine(log: PanelOperationLog): string {
  return `[${shortTime(log.createdAt)}] ${log.user}@${log.ip} ${log.detail} (${log.status})`;
}

export function formatLoginLine(log: PanelLoginLog): string {
  return `[${shortTime(log.createdAt)}] ${log.user}@${log.ip} ${log.agent} (${log.status})`;
}

export function formatSshLine(log: SshLoginLog): string {
  const source = log.port.length > 0 ? `${log.address}:${log.port}` : log.address;
  const mode = log.authMode.length > 0 ? ` ${log.authMode}` : '';
  return `[${shortTime(log.date)}] ${log.user}@${source}${mode} (${log.status})`;
}

export function formatSystemLine(log: SystemLogItem): string {
  const origin = log.service.length > 0 ? `${log.priority}/${log.service}` : log.priority;
  return `[${log.time}] [${origin}] ${log.message}`;
}

export function siteLogLines(page: SiteLogPage | undefined): string[] {
  return page == null ? [] : splitLogLines(page.content);
}

/**
 * The panel reads website logs from the head of the file (`page` 1 is oldest),
 * so a Tail view must locate the last page first. Exponential probing finds an
 * upper bound, then a binary search finds the last non-empty page. The request
 * budget keeps a huge log from growing into an unbounded read.
 */
export const SITE_LOG_TAIL_PAGE_SIZE = 500;
export const SITE_LOG_MAX_REQUESTS = 24;

export interface SiteLogTailResult {
  page: SiteLogPage;
  pageNumber: number;
  /** True when the request budget ran out before reaching the file end. */
  truncated: boolean;
}

export async function loadSiteLogTail(
  fetchPage: (page: number, pageSize: number) => Promise<SiteLogPage>,
  pageSize = SITE_LOG_TAIL_PAGE_SIZE,
): Promise<SiteLogTailResult> {
  let requests = 0;
  const read = async (page: number): Promise<SiteLogPage> => {
    requests += 1;
    return fetchPage(page, pageSize);
  };

  const first = await read(1);
  if (!first.enable || first.end) {
    return { page: first, pageNumber: 1, truncated: false };
  }

  let previous = 1;
  let previousPage = first;
  let upper = 2;

  for (;;) {
    if (requests >= SITE_LOG_MAX_REQUESTS) {
      return { page: previousPage, pageNumber: previous, truncated: true };
    }
    const response = await read(upper);
    if (response.end) {
      if (response.content.length > 0) {
        return { page: response, pageNumber: upper, truncated: false };
      }
      break;
    }
    previous = upper;
    previousPage = response;
    upper *= 2;
  }

  let low = previous;
  let lowPage = previousPage;
  let high = upper;
  while (high - low > 1) {
    if (requests >= SITE_LOG_MAX_REQUESTS) {
      return { page: lowPage, pageNumber: low, truncated: true };
    }
    const middle = Math.floor((low + high) / 2);
    const response = await read(middle);
    if (response.content.length === 0) {
      high = middle;
      continue;
    }
    if (response.end) {
      return { page: response, pageNumber: middle, truncated: false };
    }
    low = middle;
    lowPage = response;
  }

  return { page: lowPage, pageNumber: low, truncated: false };
}
