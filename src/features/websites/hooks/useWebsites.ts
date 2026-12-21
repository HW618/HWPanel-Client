import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { useOverviewPollMs } from '@/core/preferences/preferences';
import { usePollingGate } from '@/core/query/polling';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { fetchWebsites, websiteKeys } from '../api/websites';

/**
 * Read-only website list. `pollMs` overrides the overview interval; pass `false`
 * on screens that only need the list once (pickers, forms, log sources).
 */
export function useWebsites(serverId: string, focused: boolean, pollMs?: number | false) {
  const active = usePollingGate(focused);
  const defaultPollMs = useOverviewPollMs();
  const interval = pollMs === undefined ? defaultPollMs : pollMs;
  const { server, session, sessionQuery } = useServerSession(serverId);

  const listQuery = useQuery({
    queryKey: websiteKeys.list(serverId),
    queryFn: () => fetchWebsites(session!),
    enabled: session != null && active,
    refetchInterval: active ? interval : false,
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
