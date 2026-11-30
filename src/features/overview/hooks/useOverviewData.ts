import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { OVERVIEW_POLL_MS, usePollingGate } from '@/core/query/polling';

import { fetchHostSummary, fetchSnapshot, fetchTopProcesses, overviewKeys } from '../api/overview';
import type { ProcessSort } from '../api/types';
import { getServer } from '@/features/servers/api/serverRegistry';
import { openServerSession } from '@/features/servers/api/session';

/**
 * Overview data for one server. Panel queries are keyed by `serverId` and only
 * run while the polling gate is open; `/dashboard/base` is fetched once.
 */
export function useOverviewData(serverId: string, focused: boolean) {
  const active = usePollingGate(focused);
  const [sort, setSort] = useState<ProcessSort>('cpu');

  const serverQuery = useQuery({
    queryKey: [serverId, 'record'],
    queryFn: () => getServer(serverId),
    enabled: serverId.length > 0,
    staleTime: 30_000,
  });
  const server = serverQuery.data ?? null;

  const sessionQuery = useQuery({
    queryKey: [serverId, 'session'],
    queryFn: () => openServerSession(serverId),
    enabled: server != null,
    retry: false,
    staleTime: Infinity,
  });
  const session = sessionQuery.data;

  const hostQuery = useQuery({
    queryKey: overviewKeys.host(serverId),
    queryFn: () => fetchHostSummary(session!),
    enabled: session != null,
    retry: false,
    staleTime: 5 * 60_000,
  });

  const snapshotQuery = useQuery({
    queryKey: overviewKeys.snapshot(serverId),
    queryFn: () => fetchSnapshot(session!),
    enabled: session != null && active,
    refetchInterval: active ? OVERVIEW_POLL_MS : false,
    retry: false,
    staleTime: 0,
  });

  const processQuery = useQuery({
    queryKey: overviewKeys.processes(serverId, sort),
    queryFn: () => fetchTopProcesses(session!, sort),
    enabled: session != null && active,
    refetchInterval: active ? OVERVIEW_POLL_MS : false,
    retry: false,
    staleTime: 0,
  });

  // Query results are recreated every render; a ref keeps `refresh` stable for
  // pull-to-refresh callbacks.
  const refetchers = useRef({ hostQuery, processQuery, snapshotQuery });
  refetchers.current = { hostQuery, processQuery, snapshotQuery };
  const refresh = useCallback(async () => {
    const current = refetchers.current;
    await Promise.all([
      current.hostQuery.refetch(),
      current.snapshotQuery.refetch(),
      current.processQuery.refetch(),
    ]);
  }, []);

  return {
    active,
    hostQuery,
    processQuery,
    refresh,
    server,
    serverQuery,
    sessionQuery,
    setSort,
    snapshotQuery,
    sort,
  };
}
