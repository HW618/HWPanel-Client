import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { fetchWebsiteDetail, fetchWebsiteDomainEntries, websiteKeys } from '../api/websites';

/**
 * R3: domain rows (with ids) for the domain-management screen.
 *
 * The primary domain comes from the site detail, not the list: the list query
 * can still be pending (or fail) while the rows are already rendered, and the
 * delete guard must never treat the primary domain as removable.
 */
export function useWebsiteDomains(serverId: string, siteId: number, enabled = true) {
  const { session } = useServerSession(serverId);
  const ready = enabled && session != null && siteId > 0;

  const query = useQuery({
    enabled: ready,
    queryFn: () => fetchWebsiteDomainEntries(session!, siteId),
    queryKey: websiteKeys.domainEntries(serverId, siteId),
    retry: false,
    staleTime: 0,
  });

  const detailQuery = useQuery({
    enabled: ready,
    queryFn: () => fetchWebsiteDetail(session!, siteId),
    queryKey: websiteKeys.detail(serverId, siteId),
    retry: false,
    staleTime: 0,
  });

  const queryRef = useRef(query);
  queryRef.current = query;
  const detailRef = useRef(detailQuery);
  detailRef.current = detailQuery;
  const refresh = useCallback(async () => {
    await Promise.all([queryRef.current.refetch(), detailRef.current.refetch()]);
  }, []);

  return {
    detail: detailQuery.data ?? null,
    detailQuery,
    domains: query.data ?? [],
    query,
    refresh,
  };
}
