import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { fetchWebsiteDomainEntries, websiteKeys } from '../api/websites';

/** R3: domain rows (with ids) for the domain-management screen. */
export function useWebsiteDomains(serverId: string, siteId: number, enabled = true) {
  const { session } = useServerSession(serverId);
  const query = useQuery({
    enabled: enabled && session != null && siteId > 0,
    queryFn: () => fetchWebsiteDomainEntries(session!, siteId),
    queryKey: websiteKeys.domainEntries(serverId, siteId),
    retry: false,
    staleTime: 0,
  });

  const queryRef = useRef(query);
  queryRef.current = query;
  const refresh = useCallback(async () => {
    await queryRef.current.refetch();
  }, []);

  return { domains: query.data ?? [], query, refresh };
}
