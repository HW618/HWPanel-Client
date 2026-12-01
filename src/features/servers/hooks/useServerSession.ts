import { useQuery } from '@tanstack/react-query';

import { getServer } from '@/features/servers/api/serverRegistry';
import { openServerSession } from '@/features/servers/api/session';
import { serverConnectionKeys } from '../api/serverConnectionCache';

export function useServerSession(serverId: string) {
  const serverQuery = useQuery({
    queryKey: serverConnectionKeys.record(serverId),
    queryFn: () => getServer(serverId),
    enabled: serverId.length > 0,
    staleTime: 30_000,
  });
  const server = serverQuery.data ?? null;

  const sessionQuery = useQuery({
    queryKey: serverConnectionKeys.session(serverId),
    queryFn: () => openServerSession(serverId),
    enabled: server != null,
    retry: false,
    staleTime: Infinity,
  });

  return { server, serverQuery, session: sessionQuery.data ?? null, sessionQuery };
}
