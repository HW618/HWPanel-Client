import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { OVERVIEW_POLL_MS, usePollingGate } from '@/core/query/polling';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { containerKeys, fetchContainers, fetchContainerStatus } from '../api/containers';
import { composeKeys, fetchComposeList } from '../api/compose';

/**
 * Container list, status counts and compose projects for one panel, polled
 * only while the page is focused (same gate as the overview).
 */
export function useContainers(serverId: string, focused: boolean) {
  const active = usePollingGate(focused);
  const { server, session, sessionQuery } = useServerSession(serverId);

  const listQuery = useQuery({
    queryKey: containerKeys.list(serverId),
    queryFn: () => fetchContainers(session!),
    enabled: session != null && active,
    refetchInterval: active ? OVERVIEW_POLL_MS : false,
    retry: false,
    staleTime: 0,
  });

  const statusQuery = useQuery({
    queryKey: containerKeys.status(serverId),
    queryFn: () => fetchContainerStatus(session!),
    enabled: session != null && active,
    refetchInterval: active ? OVERVIEW_POLL_MS : false,
    retry: false,
    staleTime: 0,
  });

  const composeQuery = useQuery({
    queryKey: composeKeys.list(serverId),
    queryFn: () => fetchComposeList(session!),
    enabled: session != null && active,
    refetchInterval: active ? OVERVIEW_POLL_MS : false,
    retry: false,
    staleTime: 0,
  });

  const refetchers = useRef({ composeQuery, listQuery, statusQuery });
  refetchers.current = { composeQuery, listQuery, statusQuery };
  const refresh = useCallback(async () => {
    await Promise.all([
      refetchers.current.listQuery.refetch(),
      refetchers.current.statusQuery.refetch(),
      refetchers.current.composeQuery.refetch(),
    ]);
  }, []);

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
