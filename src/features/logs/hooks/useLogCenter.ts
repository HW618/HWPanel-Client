import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  centerCacheId,
  readCenterLogCache,
  readSiteLogCache,
  siteCacheId,
  writeCenterLogCache,
  writeSiteLogCache,
  type CachedCenterLogPage,
  type CachedSiteLogPage,
} from '@/core/logs/cache';
import { filterLogLines, prependOlderLines, splitLogLines } from '@/core/logs/filter';
import { LOG_STALE_MS } from '@/core/query/policy';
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
  /** True when stale lines stay visible because the latest refresh failed. */
  refreshFailed: boolean;
  /** Failed SSH login sources from the loaded page (M4 blacklist handoff). */
  sshFailures: SshFailure[];
}

type CenterSource =
  'panel-ops' | 'panel-login' | 'runtime-core' | 'runtime-agent' | 'host' | 'ssh-login';

interface CenterPage extends CachedCenterLogPage {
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

  const cacheId = centerCacheId(source, lineCount);
  const cachedQuery = useQuery<CachedCenterLogPage | null>({
    enabled: serverId.length > 0,
    queryFn: () => readCenterLogCache(serverId, cacheId),
    queryKey: logKeys.cache(serverId, 'center', cacheId),
    retry: false,
    staleTime: Infinity,
  });

  const primary = useQuery<CenterPage>({
    enabled: focused && session != null && cachedQuery.isFetched,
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
    placeholderData: cachedQuery.data ?? undefined,
    queryKey: [...logKeys.system(serverId, service, undefined), 'center', source, lineCount],
    retry: false,
    staleTime: LOG_STALE_MS,
  });

  // Refresh the local copy only from a real response, never from the
  // placeholder that was just read back from that same copy.
  useEffect(() => {
    if (primary.data == null || primary.isPlaceholderData) {
      return;
    }
    void writeCenterLogCache(serverId, cacheId, {
      cursor: primary.data.cursor,
      hasMore: primary.data.hasMore,
      lines: primary.data.lines,
      sshItems: primary.data.sshItems,
      system: primary.data.system,
      total: primary.data.total,
    });
  }, [cacheId, primary.data, primary.isPlaceholderData, serverId]);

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
    } catch {
      // Keep the loaded range; the same button retries without losing lines.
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

  // A failed fetch drops the query's placeholder, so fall back to the page that
  // was read from disk at mount. Successful data always wins over it.
  const page: CachedCenterLogPage | undefined =
    primary.data ?? (primary.error != null ? (cachedQuery.data ?? undefined) : undefined);

  const lines = useMemo(() => [...olderLines, ...(page?.lines ?? [])], [olderLines, page]);

  const sshFailures = useMemo<SshFailure[]>(() => {
    if (source !== 'ssh-login') {
      return [];
    }
    const seen = new Set<string>();
    const failures: SshFailure[] = [];
    for (const item of page?.sshItems ?? []) {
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
  }, [page, source]);

  // The local cache read gates the network query, so a disabled primary is not
  // loading yet. Count that read as loading to keep non-system sources from
  // flashing the empty state before the cache answers.
  const cachePending = serverId.length > 0 && !cachedQuery.isFetched;
  const primaryError = primary.error == null ? null : stateFromError(primary.error);
  const statusError = statusQuery.error == null ? null : stateFromError(statusQuery.error);
  // A revoked permission or an unsupported endpoint must never be papered over
  // with cached lines; any other failure can keep them visible with a banner.
  const accessError =
    primaryError === 'no-permission' || primaryError === 'unsupported'
      ? primaryError
      : statusError === 'no-permission' || statusError === 'unsupported'
        ? statusError
        : null;
  const linesAvailable = lines.length > 0;

  let state: LogViewState;
  let refreshFailed = false;
  if (accessError != null) {
    state = accessError;
  } else if ((primaryError != null || statusError != null) && linesAvailable) {
    state = 'ready';
    refreshFailed = true;
  } else if (primaryError != null) {
    state = primaryError;
  } else if (statusError != null) {
    state = statusError;
  } else if (primary.isLoading || cachePending) {
    state = 'loading';
  } else if (system) {
    // A cached page may render before the status probe returns; keep the lines
    // visible and let the probe refine the empty/not-collected state.
    state =
      statusQuery.data == null
        ? linesAvailable
          ? 'ready'
          : 'loading'
        : systemLogState(statusQuery.data, lines.length);
  } else {
    state = linesAvailable ? 'ready' : 'empty';
  }

  const canLoadOlder =
    primary.data != null &&
    // Paging from a cached page would mix an old cursor with a fresh head.
    !primary.isPlaceholderData &&
    (primary.data.system
      ? (olderCursor.length > 0 ? olderCursor : primary.data.cursor).length > 0
      : primary.data.total != null && primary.data.total > lines.length);

  const refresh = useCallback(async () => {
    setOlderState({ key: scopeKey, lines: [] });
    setPageState({ key: scopeKey, page: 2 });
    setCursorState({ cursor: '', key: scopeKey });
    try {
      await primary.refetch();
      if (system) {
        await statusQuery.refetch();
      }
    } catch {
      // The stale banner stays up and offers the same retry again.
    }
  }, [primary, scopeKey, statusQuery, system]);

  return {
    canLoadOlder,
    lines,
    loadedCount: lines.length,
    loadOlder,
    loadingOlder,
    refresh,
    refreshFailed,
    sshFailures,
    state,
    systemStatus: statusQuery.data,
    total: page?.total ?? null,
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
  /** True when stale lines stay visible because the latest refresh failed. */
  refreshFailed: boolean;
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

  const cacheId = siteCacheId(siteId, logType, pageSize);
  const cachedQuery = useQuery<CachedSiteLogPage | null>({
    // Read the local copy even before a session exists, so an offline start
    // still shows the last read page instead of a permanent skeleton.
    enabled: enabled && siteId > 0 && serverId.length > 0,
    queryFn: () => readSiteLogCache(serverId, cacheId),
    queryKey: logKeys.cache(serverId, 'site', cacheId),
    retry: false,
    staleTime: Infinity,
  });

  const tailQuery = useQuery({
    enabled: active && cachedQuery.isFetched,
    queryFn: () =>
      loadSiteLogTail(
        (page, size) => fetchSiteLogPage(session!, { logType, page, pageSize: size, siteId }),
        pageSize,
      ),
    placeholderData: cachedQuery.data ?? undefined,
    queryKey: [...logKeys.site(serverId, siteId, logType, 0, pageSize), 'tail'],
    retry: false,
    staleTime: LOG_STALE_MS,
  });

  useEffect(() => {
    if (tailQuery.data == null || tailQuery.isPlaceholderData) {
      return;
    }
    void writeSiteLogCache(serverId, cacheId, tailQuery.data);
  }, [cacheId, serverId, tailQuery.data, tailQuery.isPlaceholderData]);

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
  // A failed fetch drops the query's placeholder, so fall back to the tail that
  // was read from disk at mount. Fresh data always wins over it.
  const tailData: CachedSiteLogPage | undefined =
    tailQuery.data ?? (tailQuery.error != null ? (cachedQuery.data ?? undefined) : undefined);
  const currentPage =
    (oldestState.key === scopeKey ? oldestState.page : null) ?? tailQuery.data?.pageNumber ?? null;

  const tailLines = useMemo(() => {
    const page = tailData?.page;
    return page == null || !page.enable ? [] : splitLogLines(page.content);
  }, [tailData]);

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
        lines: prependOlderLines(current.key === scopeKey ? current.lines : [], older).lines,
      }));
      setOldestState({ key: scopeKey, page: currentPage - 1 });
    } catch {
      // Keep the loaded range; the same button retries without losing lines.
    } finally {
      inFlight.current = false;
      setLoadingOlder(false);
    }
  }, [currentPage, logType, pageSize, scopeKey, session, siteId]);

  const refresh = useCallback(async () => {
    setOlderState({ key: scopeKey, lines: [] });
    setOldestState({ key: scopeKey, page: null });
    try {
      await tailQuery.refetch();
    } catch {
      // The stale banner stays up and offers the same retry again.
    }
  }, [scopeKey, tailQuery]);

  const lines = useMemo(() => [...olderLines, ...tailLines], [olderLines, tailLines]);

  const tailError = tailQuery.error == null ? null : stateFromError(tailQuery.error);
  const linesAvailable = lines.length > 0;

  let state: LogViewState;
  let refreshFailed = false;
  if (tailError === 'no-permission' || tailError === 'unsupported') {
    state = tailError;
  } else if (tailError != null && linesAvailable) {
    state = 'ready';
    refreshFailed = true;
  } else if (tailError != null) {
    state = tailError;
  } else if (tailQuery.isLoading || tailData == null) {
    state = 'loading';
  } else {
    state = siteLogState(tailData.page, lines.length);
  }

  return {
    // Paging from a cached tail would mix an old page number with a fresh head.
    canLoadOlder: !tailQuery.isPlaceholderData && currentPage != null && currentPage > 1,
    lines,
    loadOlder,
    loadingOlder,
    path: tailData?.page.path ?? '',
    refresh,
    refreshFailed,
    state,
    totalLoaded: lines.length,
    truncated: tailData?.truncated === true,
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
