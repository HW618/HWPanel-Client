import { useQuery } from '@tanstack/react-query';

import { getServer } from '@/features/servers/api/serverRegistry';
import { openServerSession } from '@/features/servers/api/session';

/**
 * Server record + authenticated session for one panel. Shared by features
 * that do not need the overview snapshot (containers, apps, tasks, websites).
 */
export function useServerSession(serverId: string) {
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

  return { server, serverQuery, session: sessionQuery.data ?? null, sessionQuery };
}
