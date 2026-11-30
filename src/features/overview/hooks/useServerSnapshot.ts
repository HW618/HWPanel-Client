import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { useOverviewPollMs } from '@/core/preferences/preferences';
import { getServer } from '@/features/servers/api/serverRegistry';
import { openServerSession } from '@/features/servers/api/session';

import { fetchHostSummary, fetchSnapshot, overviewKeys } from '../api/overview';

/**
 * Server record, session, static host facts and the gated live snapshot.
 * Queries are keyed by `serverId` and only poll while `active` is true; the
 * optional `net` picks a single interface (drill-down) without colliding with
 * the `all`-interface overview snapshot cache.
 */
export function useServerSnapshot(serverId: string, active: boolean, net = 'all') {
  const pollMs = useOverviewPollMs();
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
  const session = sessionQuery.data ?? null;

  const hostQuery = useQuery({
    queryKey: overviewKeys.host(serverId),
    queryFn: () => fetchHostSummary(session!),
    enabled: session != null,
    retry: false,
    staleTime: 5 * 60_000,
  });

  const snapshotQuery = useQuery({
    queryKey:
      net === 'all'
        ? overviewKeys.snapshot(serverId)
        : ([...overviewKeys.snapshot(serverId), 'net', net] as const),
    queryFn: () => fetchSnapshot(session!, net === 'all' ? {} : { net }),
    enabled: session != null && active,
    refetchInterval: active ? pollMs : false,
    retry: false,
    staleTime: 0,
  });

  // Query results are recreated every render; a ref keeps `refetch` stable.
  const refetchers = useRef({ hostQuery, snapshotQuery });
  refetchers.current = { hostQuery, snapshotQuery };
  const refetch = useCallback(async () => {
    const current = refetchers.current;
    await Promise.all([current.hostQuery.refetch(), current.snapshotQuery.refetch()]);
  }, []);

  return {
    hostQuery,
    refetch,
    server,
    serverQuery,
    session,
    sessionQuery,
    snapshotQuery,
  };
}
