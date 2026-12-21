import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { OVERVIEW_POLL_MS, usePollingGate } from '@/core/query/polling';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { cronKeys, fetchCronTasks } from '../api/cron';

/** Cron task list, polled only while the screen is focused and foregrounded. */
export function useCronTasks(
  serverId: string,
  focused: boolean,
  info = '',
  pollMs: number | false = OVERVIEW_POLL_MS,
) {
  const active = usePollingGate(focused);
  const { server, session, sessionQuery } = useServerSession(serverId);

  const listQuery = useQuery({
    queryKey: [...cronKeys.list(serverId), info],
    queryFn: () => fetchCronTasks(session!, info),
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

  return { active, listQuery, refresh, server, session, sessionQuery };
}
