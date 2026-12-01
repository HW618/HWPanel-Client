import { useQuery } from '@tanstack/react-query';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { fetchHttpsConfig, websiteKeys } from '../api/websites';

/** HTTPS state for one site (`GET /websites/:id/https`). */
export function useHttpsConfig(serverId: string, siteId: number, enabled = true) {
  const { session } = useServerSession(serverId);
  const query = useQuery({
    enabled: enabled && session != null && siteId > 0,
    queryFn: () => fetchHttpsConfig(session!, siteId),
    queryKey: websiteKeys.https(serverId, siteId),
    retry: false,
    staleTime: 0,
  });
  return { https: query.data ?? null, query };
}
