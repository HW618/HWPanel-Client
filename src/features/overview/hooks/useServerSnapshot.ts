import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { useOverviewPollMs } from '@/core/preferences/preferences';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { fetchHostSummary, fetchSnapshot, overviewKeys } from '../api/overview';
import { loadStoredSnapshot, saveStoredSnapshot } from '../api/snapshotStore';

/**
 * Server record, session, static host facts and the gated live snapshot.
 * Queries are keyed by `serverId` and only poll while `active` is true; the
 * optional `net` picks a single interface (drill-down) without colliding with
 * the `all`-interface overview snapshot cache.
 */
export function useServerSnapshot(serverId: string, active: boolean, net = 'all') {
  const pollMs = useOverviewPollMs();
  const { server, serverQuery, session, sessionQuery } = useServerSession(serverId);

  const hostQuery = useQuery({
    queryKey: overviewKeys.host(serverId),
    queryFn: () => fetchHostSummary(session!),
    enabled: session != null,
    retry: false,
    staleTime: 5 * 60_000,
  });

  const storedQuery = useQuery({
    queryKey: [serverId, 'overview', 'snapshot-stored', net] as const,
    queryFn: () => loadStoredSnapshot(serverId, net),
    enabled: serverId.length > 0,
    retry: false,
    staleTime: Infinity,
  });

  const snapshotQuery = useQuery({
    queryKey:
      net === 'all'
        ? overviewKeys.snapshot(serverId)
        : ([...overviewKeys.snapshot(serverId), 'net', net] as const),
    placeholderData: storedQuery.data ?? undefined,
    queryFn: async () => {
      const snapshot = await fetchSnapshot(session!, net === 'all' ? {} : { net });
      void saveStoredSnapshot(serverId, net, snapshot).catch(() => undefined);
      return snapshot;
    },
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
