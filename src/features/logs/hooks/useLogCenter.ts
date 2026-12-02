import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState } from 'react';

import { filterLogLines, prependOlderLines, splitLogLines } from '@/core/logs/filter';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import {
  fetchLoginLogs,
  fetchOperationLogs,
  fetchSiteLogPage,
  fetchSshLoginLogs,
  fetchSystemLogPage,
  fetchSystemLogStatus,
  logKeys,
} from '../api/logs';
import type { SiteLogType, SshLoginLog, SystemLogStatus } from '../api/types';
import {
  formatLoginLine,
  formatOperationLine,
  formatSshLine,
  formatSystemLine,
  loadSiteLogTail,
  siteLogState,
  stateFromError,
  systemLogState,
  type LogViewState,
} from '../logView';

export type LogLineCount = 50 | 100 | 500;

const SYSTEM_SERVICE: Record<string, string | undefined> = {
  'runtime-core': '1panel-core.service',
  'runtime-agent': '1panel-agent.service',
};

export interface SshFailure {
  address: string;
  user: string;
  date: string;
}

export interface LogCenterResult {
  state: LogViewState;
  lines: string[];
  loadedCount: number;
  total: number | null;
  canLoadOlder: boolean;
  loadingOlder: boolean;
  loadOlder: () => Promise<void>;
  refresh: () => Promise<void>;
  systemStatus: SystemLogStatus | undefined;
  truncated: boolean;
  /** Failed SSH login sources from the loaded page (M4 blacklist handoff). */
  sshFailures: SshFailure[];
}

type CenterSource =
  | 'panel-ops'
  | 'panel-login'
  | 'runtime-core'
  | 'runtime-agent'
  | 'host'
  | 'ssh-login';

interface CenterPage {
  lines: string[];
  total: number | null;
  cursor: string;
  hasMore: boolean;
  system: boolean;
  sshItems?: SshLoginLog[];
}

function isSystemSource(source: CenterSource): boolean {
  return source === 'runtime-core' || source === 'runtime-agent' || source === 'host';
}

/** One read-only source for the log centre; site sources use `useSiteLogs`. */
export function useLogCenter(
  serverId: string,
  source: CenterSource,
  lineCount: LogLineCount,
  focused: boolean,
): LogCenterResult {
  const { session } = useServerSession(serverId);
  const system = isSystemSource(source);
  const service = SYSTEM_SERVICE[source];

  const statusQuery = useQuery({
    enabled: focused && system && session != null,
    queryFn: () => fetchSystemLogStatus(session!),
    queryKey: logKeys.systemStatus(serverId),
    retry: false,
    staleTime: 0,
  });

  const primary = useQuery<CenterPage>({
    enabled: focused && session != null,
    queryFn: () => {
      if (source === 'panel-ops') {
        return fetchOperationLogs(session!, 1, lineCount).then((page) => ({
          cursor: '',
          hasMore: false,
          lines: [...page.items].reverse().map(formatOperationLine),
          total: page.total,
          system: false,
        }));
      }
      if (source === 'panel-login') {
        return fetchLoginLogs(session!, 1, lineCount).then((page) => ({
          cursor: '',
          hasMore: false,
          lines: [...page.items].reverse().map(formatLoginLine),
          total: page.total,
          system: false,
        }));
      }
      if (source === 'ssh-login') {
        return fetchSshLoginLogs(session!, { page: 1, pageSize: lineCount }).then((page) => ({
          cursor: '',
          hasMore: false,
          lines: [...page.items].reverse().map(formatSshLine),
          sshItems: page.items,
          total: page.total,
          system: false,
        }));
      }
      return fetchSystemLogPage(session!, { pageSize: lineCount, service }).then((page) => ({
        cursor: page.nextCursor,
        hasMore: page.hasMore,
        lines: [...page.items].reverse().map(formatSystemLine),
        total: null,
        system: true,
      }));
    },
    queryKey: [
      ...logKeys.system(serverId, service, undefined),
      'center',
      source,
      lineCount,
    ],
    retry: false,
    staleTime: 0,
  });

  // Loaded older chunks are keyed by instance/source/window so a server switch
  // can never render a previous instance's lines (M2 instance isolation).
  const scopeKey = `${serverId}|${source}|${lineCount}`;
  const [olderState, setOlderState] = useState<{ key: string; lines: string[] }>({
    key: scopeKey,
    lines: [],
  });
  const [pageState, setPageState] = useState<{ key: string; page: number }>({
    key: scopeKey,
    page: 2,
  });
  const [cursorState, setCursorState] = useState<{ key: string; cursor: string }>({
    key: scopeKey,
    cursor: '',
  });
  const [loadingOlder, setLoadingOlder] = useState(false);
  const inFlight = useRef(false);

  const olderLines = useMemo(
    () => (olderState.key === scopeKey ? olderState.lines : []),
    [olderState, scopeKey],
  );
  const olderPage = pageState.key === scopeKey ? pageState.page : 2;
  const olderCursor = cursorState.key === scopeKey ? cursorState.cursor : '';

  const setOlder = useCallback(
    (update: (current: string[]) => string[]) => {
      setOlderState((current) => ({
        key: scopeKey,
        lines: update(current.key === scopeKey ? current.lines : []),
      }));
    },
    [scopeKey],
  );

  const loadOlder = useCallback(async () => {
    if (inFlight.current || session == null || primary.data == null) {
      return;
    }
    const cursor = olderCursor.length > 0 ? olderCursor : primary.data.cursor;
    const total = primary.data.total;
    if (
      primary.data.system
        ? cursor.length === 0
        : total != null && olderLines.length + primary.data.lines.length >= total
    ) {
      return;
    }
    inFlight.current = true;
    setLoadingOlder(true);
    try {
      if (primary.data.system) {
        const page = await fetchSystemLogPage(session, {
          cursor: olderCursor.length > 0 ? olderCursor : primary.data.cursor,
          pageSize: lineCount,
          service,
        });
        const older = [...page.items].reverse().map(formatSystemLine);
        setOlder((current) => [...older, ...current]);
        setCursorState({ cursor: page.nextCursor, key: scopeKey });
      } else if (source === 'panel-ops') {
        const page = await fetchOperationLogs(session, olderPage, lineCount);
        const older = [...page.items].reverse().map(formatOperationLine);
        setOlder((current) => prependOlderLines(current, older).lines);
        setPageState({ key: scopeKey, page: olderPage + 1 });
      } else if (source === 'panel-login') {
        const page = await fetchLoginLogs(session, olderPage, lineCount);
        const older = [...page.items].reverse().map(formatLoginLine);
        setOlder((current) => prependOlderLines(current, older).lines);
        setPageState({ key: scopeKey, page: olderPage + 1 });
      } else {
        const page = await fetchSshLoginLogs(session, { page: olderPage, pageSize: lineCount });
        const older = [...page.items].reverse().map(formatSshLine);
        setOlder((current) => prependOlderLines(current, older).lines);
        setPageState({ key: scopeKey, page: olderPage + 1 });
      }
    } finally {
      inFlight.current = false;
      setLoadingOlder(false);
    }
  }, [
    lineCount,
    olderCursor,
    olderLines.length,
    olderPage,
    primary.data,
    scopeKey,
    service,
    session,
    setOlder,
    source,
  ]);

  const lines = useMemo(
    () => [...olderLines, ...(primary.data?.lines ?? [])],
    [olderLines, primary.data],
  );

  const sshFailures = useMemo<SshFailure[]>(() => {
    if (source !== 'ssh-login') {
      return [];
    }
    const seen = new Set<string>();
    const failures: SshFailure[] = [];
    for (const item of primary.data?.sshItems ?? []) {
      if (/^success$/i.test(item.status) || item.address.length === 0) {
        continue;
      }
      if (seen.has(item.address)) {
        continue;
      }
      seen.add(item.address);
      failures.push({ address: item.address, date: item.date, user: item.user });
    }
    return failures;
  }, [primary.data, source]);

  let state: LogViewState;
  if (primary.error != null) {
    state = stateFromError(primary.error);
  } else if (statusQuery.error != null) {
    state = stateFromError(statusQuery.error);
  } else if (primary.isLoading) {
    state = 'loading';
  } else if (system) {
    state = systemLogState(statusQuery.data, lines.length);
  } else {
    state = lines.length === 0 ? 'empty' : 'ready';
  }

  const canLoadOlder = primary.data
    ? primary.data.system
      ? (olderCursor.length > 0 ? olderCursor : primary.data.cursor).length > 0
      : primary.data.total != null && primary.data.total > lines.length
    : false;

  const refresh = useCallback(async () => {
    setOlderState({ key: scopeKey, lines: [] });
    setPageState({ key: scopeKey, page: 2 });
    setCursorState({ cursor: '', key: scopeKey });
    await primary.refetch();
    if (system) {
      await statusQuery.refetch();
    }
  }, [primary, scopeKey, statusQuery, system]);

  return {
    canLoadOlder,
    lines,
    loadedCount: lines.length,
    loadOlder,
    loadingOlder,
    refresh,
    sshFailures,
    state,
    systemStatus: statusQuery.data,
    total: primary.data?.total ?? null,
    truncated: false,
  };
}

export interface SiteLogsResult {
  state: LogViewState;
  lines: string[];
  totalLoaded: number;
  canLoadOlder: boolean;
  loadingOlder: boolean;
  loadOlder: () => Promise<void>;
  refresh: () => Promise<void>;
  truncated: boolean;
  path: string;
}

/**
 * Site error/access log tail. The panel pages from the head of the file, so
 * the first read seeks the last page and later reads walk backwards.
 */
export function useSiteLogs(
  serverId: string,
  siteId: number,
  logType: SiteLogType,
  pageSize: number,
  enabled: boolean,
): SiteLogsResult {
  const { session } = useServerSession(serverId);
  const active = enabled && session != null && siteId > 0;

  const tailQuery = useQuery({
    enabled: active,
    queryFn: () =>
      loadSiteLogTail(
        (page, size) => fetchSiteLogPage(session!, { logType, page, pageSize: size, siteId }),
        pageSize,
      ),
    queryKey: [...logKeys.site(serverId, siteId, logType, 0, pageSize), 'tail'],
    retry: false,
    staleTime: 0,
  });

  const scopeKey = `${serverId}|${siteId}|${logType}|${pageSize}`;
  const [olderState, setOlderState] = useState<{ key: string; lines: string[] }>({
    key: scopeKey,
    lines: [],
  });
  const [oldestState, setOldestState] = useState<{ key: string; page: number | null }>({
    key: scopeKey,
    page: null,
  });
  const [loadingOlder, setLoadingOlder] = useState(false);
  const inFlight = useRef(false);

  const olderLines = useMemo(
    () => (olderState.key === scopeKey ? olderState.lines : []),
    [olderState, scopeKey],
  );
  const currentPage =
    (oldestState.key === scopeKey ? oldestState.page : null) ??
    tailQuery.data?.pageNumber ??
    null;

  const tailLines = useMemo(() => {
    const page = tailQuery.data?.page;
    return page == null || !page.enable ? [] : splitLogLines(page.content);
  }, [tailQuery.data]);

  const loadOlder = useCallback(async () => {
    if (inFlight.current || session == null || currentPage == null || currentPage <= 1) {
      return;
    }
    inFlight.current = true;
    setLoadingOlder(true);
    try {
      const page = await fetchSiteLogPage(session, {
        logType,
        page: currentPage - 1,
        pageSize,
        siteId,
      });
      const older = page.enable ? splitLogLines(page.content) : [];
      setOlderState((current) => ({
        key: scopeKey,
        lines: prependOlderLines(
          current.key === scopeKey ? current.lines : [],
          older,
        ).lines,
      }));
      setOldestState({ key: scopeKey, page: currentPage - 1 });
    } finally {
      inFlight.current = false;
      setLoadingOlder(false);
    }
  }, [currentPage, logType, pageSize, scopeKey, session, siteId]);

  const refresh = useCallback(async () => {
    setOlderState({ key: scopeKey, lines: [] });
    setOldestState({ key: scopeKey, page: null });
    await tailQuery.refetch();
  }, [scopeKey, tailQuery]);

  const lines = useMemo(() => [...olderLines, ...tailLines], [olderLines, tailLines]);

  let state: LogViewState;
  if (tailQuery.error != null) {
    state = stateFromError(tailQuery.error);
  } else if (tailQuery.isLoading || tailQuery.data == null) {
    state = 'loading';
  } else {
    state = siteLogState(tailQuery.data.page, lines.length);
  }

  return {
    canLoadOlder: currentPage != null && currentPage > 1,
    lines,
    loadOlder,
    loadingOlder,
    path: tailQuery.data?.page.path ?? '',
    refresh,
    state,
    totalLoaded: lines.length,
    truncated: tailQuery.data?.truncated === true,
  };
}

/** Keyword + status-class filtering stays local to the loaded range. */
export function filterLoadedLines(
  lines: readonly string[],
  keyword: string,
  statusClass: '2xx' | '3xx' | '4xx' | '5xx' | null,
): string[] {
  return filterLogLines(lines, { keyword, statusClass });
}
