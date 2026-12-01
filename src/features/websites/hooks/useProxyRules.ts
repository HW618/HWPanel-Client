import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { fetchProxyRules, websiteKeys } from '../api/websites';

/** Proxy locations for one site; static sites return an empty list. */
export function useProxyRules(serverId: string, siteId: number, enabled = true) {
  const { session, sessionQuery } = useServerSession(serverId);
  const query = useQuery({
    queryKey: websiteKeys.proxyRules(serverId, siteId),
    queryFn: () => fetchProxyRules(session!, siteId),
    enabled: enabled && session != null && siteId > 0,
    retry: false,
    staleTime: 0,
  });

  const queryRef = useRef(query);
  queryRef.current = query;
  const refresh = useCallback(async () => {
    await queryRef.current.refetch();
  }, []);

  return { query, refresh, rules: query.data ?? [], session, sessionQuery };
}
