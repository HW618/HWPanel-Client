import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { useOverviewPollMs } from '@/core/preferences/preferences';
import { usePollingGate } from '@/core/query/polling';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { fetchWebsites, websiteKeys } from '../api/websites';

/** Read-only website list, polled only while focused and foregrounded. */
export function useWebsites(serverId: string, focused: boolean) {
  const active = usePollingGate(focused);
  const pollMs = useOverviewPollMs();
  const { server, session, sessionQuery } = useServerSession(serverId);

  const listQuery = useQuery({
    queryKey: websiteKeys.list(serverId),
    queryFn: () => fetchWebsites(session!),
    enabled: session != null && active,
    refetchInterval: active ? pollMs : false,
    retry: false,
    staleTime: 0,
  });

  const listRef = useRef(listQuery);
  listRef.current = listQuery;
  const refresh = useCallback(async () => {
    await listRef.current.refetch();
  }, []);

  return {
    active,
    list: listQuery.data ?? [],
    listQuery,
    refresh,
    server,
    session,
    sessionQuery,
  };
}
