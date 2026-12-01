import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { OVERVIEW_POLL_MS, usePollingGate } from '@/core/query/polling';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { appKeys, fetchInstalledApps } from '../api/apps';

/** Installed applications; polled while the page is focused and foregrounded. */
export function useInstalledApps(serverId: string, focused: boolean, poll = true) {
  const active = usePollingGate(focused);
  const { server, session, sessionQuery } = useServerSession(serverId);

  const listQuery = useQuery({
    queryKey: appKeys.installed(serverId),
    queryFn: () => fetchInstalledApps(session!),
    enabled: session != null && active,
    refetchInterval: active && poll ? OVERVIEW_POLL_MS : false,
    retry: false,
    staleTime: 0,
  });

  const listRef = useRef(listQuery);
  listRef.current = listQuery;
  const refresh = useCallback(async () => {
    await listRef.current.refetch();
  }, []);

  return { active, listQuery, refresh, server, session, sessionQuery };
}
