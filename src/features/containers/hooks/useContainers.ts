import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { usePollingGate } from '@/core/query/polling';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { containerKeys, fetchContainers, fetchContainerStatus } from '../api/containers';
import { composeKeys, fetchComposeList } from '../api/compose';

/** Container screens refresh counts and lifecycle state once a minute. */
export const CONTAINER_POLL_MS = 60_000;

export interface UseContainersOptions {
  /** Also fetch status counts and compose projects (needed only on the container screens). */
  extras?: boolean;
  /** Auto-refresh interval; `false` means manual refresh only. */
  pollMs?: number | false;
}

/**
 * Container list, status counts and compose projects for one panel, polled
 * only while the page is focused (same gate as the overview).
 */
export function useContainers(
  serverId: string,
  focused: boolean,
  { extras = true, pollMs = CONTAINER_POLL_MS }: UseContainersOptions = {},
) {
  const active = usePollingGate(focused);
  const { server, session, sessionQuery } = useServerSession(serverId);
  const interval = active ? pollMs : false;

  const listQuery = useQuery({
    queryKey: containerKeys.list(serverId),
    queryFn: () => fetchContainers(session!),
    enabled: session != null && active,
    refetchInterval: interval,
    retry: false,
    staleTime: 0,
  });

  const statusQuery = useQuery({
    queryKey: containerKeys.status(serverId),
    queryFn: () => fetchContainerStatus(session!),
    enabled: session != null && active && extras,
    refetchInterval: extras ? interval : false,
    retry: false,
    staleTime: 0,
  });

  const composeQuery = useQuery({
    queryKey: composeKeys.list(serverId),
    queryFn: () => fetchComposeList(session!),
    enabled: session != null && active && extras,
    refetchInterval: extras ? interval : false,
    retry: false,
    staleTime: 0,
  });

  const refetchers = useRef({ composeQuery, listQuery, statusQuery });
  refetchers.current = { composeQuery, listQuery, statusQuery };
  const refresh = useCallback(async () => {
    const current = refetchers.current;
    await Promise.all([
      current.listQuery.refetch(),
      extras ? current.statusQuery.refetch() : null,
      extras ? current.composeQuery.refetch() : null,
    ]);
  }, [extras]);

  return {
    active,
    composeQuery,
    listQuery,
    refresh,
    server,
    session,
    sessionQuery,
    statusQuery,
  };
}
