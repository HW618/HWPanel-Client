import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { OVERVIEW_POLL_MS, usePollingGate } from '@/core/query/polling';

import { fetchTopProcesses, overviewKeys } from '../api/overview';
import type { ProcessSort } from '../api/types';
import { useServerSnapshot } from './useServerSnapshot';

/**
 * Overview data for one server. Panel queries are keyed by `serverId` and only
 * run while the polling gate is open; `/dashboard/base` is fetched once.
 */
export function useOverviewData(serverId: string, focused: boolean) {
  const active = usePollingGate(focused);
  const [sort, setSort] = useState<ProcessSort>('cpu');
  const source = useServerSnapshot(serverId, active);
  const session = source.session;

  const processQuery = useQuery({
    queryKey: overviewKeys.processes(serverId, sort),
    queryFn: () => fetchTopProcesses(session!, sort),
    enabled: session != null && active,
    refetchInterval: active ? OVERVIEW_POLL_MS : false,
    retry: false,
    staleTime: 0,
  });

  const processRef = useRef(processQuery);
  processRef.current = processQuery;
  const { refetch } = source;
  const refresh = useCallback(async () => {
    await Promise.all([refetch(), processRef.current.refetch()]);
  }, [refetch]);

  return {
    active,
    hostQuery: source.hostQuery,
    processQuery,
    refresh,
    server: source.server,
    serverQuery: source.serverQuery,
    sessionQuery: source.sessionQuery,
    setSort,
    snapshotQuery: source.snapshotQuery,
    sort,
  };
}
