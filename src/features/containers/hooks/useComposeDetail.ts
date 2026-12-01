import { useQuery } from '@tanstack/react-query';

import { OVERVIEW_POLL_MS, usePollingGate } from '@/core/query/polling';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { composeKeys, fetchComposeList } from '../api/compose';

/** Compose project resolved from the list endpoint (no dedicated detail API). */
export function useComposeDetail(serverId: string, name: string, focused: boolean) {
  const active = usePollingGate(focused);
  const { server, session, sessionQuery } = useServerSession(serverId);

  const listQuery = useQuery({
    queryKey: composeKeys.list(serverId),
    queryFn: () => fetchComposeList(session!),
    enabled: session != null && active,
    refetchInterval: active ? OVERVIEW_POLL_MS : false,
    retry: false,
    staleTime: 0,
  });

  const project = listQuery.data?.find((item) => item.name === name) ?? null;

  return { listQuery, project, server, session, sessionQuery };
}
