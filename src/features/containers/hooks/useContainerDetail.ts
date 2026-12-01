import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { OVERVIEW_POLL_MS, usePollingGate } from '@/core/query/polling';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { containerKeys, fetchContainerDetail, operateContainer } from '../api/containers';
import type { ContainerAction } from '../api/types';

/**
 * Detail + operate for one container. Every write refetches the detail so the
 * screen never shows a stale state (contract §3.2 / AC-04.1).
 */
export function useContainerDetail(serverId: string, name: string, focused: boolean) {
  const active = usePollingGate(focused);
  const { server, session, sessionQuery } = useServerSession(serverId);

  const detailQuery = useQuery({
    queryKey: containerKeys.detail(serverId, name),
    queryFn: () => fetchContainerDetail(session!, name),
    enabled: session != null && active && name.length > 0,
    refetchInterval: active ? OVERVIEW_POLL_MS : false,
    retry: false,
    staleTime: 0,
  });

  const [pending, setPending] = useState<ContainerAction | null>(null);
  const [gone, setGone] = useState(false);
  const running = useRef(false);

  const operate = useCallback(
    async (action: ContainerAction): Promise<boolean> => {
      if (session == null || running.current) {
        return false;
      }
      running.current = true;
      setPending(action);
      try {
        await operateContainer(session, action, name);
        if (action === 'remove') {
          setGone(true);
        } else {
          await detailQuery.refetch();
        }
        return true;
      } catch {
        return false;
      } finally {
        running.current = false;
        setPending(null);
      }
    },
    [detailQuery, name, session],
  );

  return { detailQuery, gone, operate, pending, server, session, sessionQuery };
}
