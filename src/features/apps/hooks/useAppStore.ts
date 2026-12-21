import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { usePollingGate } from '@/core/query/polling';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { appKeys, fetchAppTags, fetchCatalog } from '../api/apps';

export interface CatalogFilters {
  name: string;
  tags: readonly string[];
}

/**
 * Store catalog + tags for one panel. Tags are static reference data; the
 * catalog re-queries whenever the submitted keyword or tag filter changes.
 */
export function useAppStore(serverId: string, focused: boolean, filters: CatalogFilters) {
  const active = usePollingGate(focused);
  const { server, session, sessionQuery } = useServerSession(serverId);
  const tagKey = filters.tags.join(',');

  const tagsQuery = useQuery({
    queryKey: appKeys.tags(serverId),
    queryFn: () => fetchAppTags(session!),
    enabled: session != null && active,
    retry: false,
    staleTime: 300_000,
  });

  const catalogQuery = useQuery({
    queryKey: [...appKeys.catalog(serverId), filters.name, tagKey],
    queryFn: () => fetchCatalog(session!, { name: filters.name, tags: filters.tags }),
    enabled: session != null && active,
    retry: false,
    staleTime: 0,
  });

  const refetchers = useRef({ catalogQuery, tagsQuery });
  refetchers.current = { catalogQuery, tagsQuery };
  const refresh = useCallback(async () => {
    await Promise.all([
      refetchers.current.catalogQuery.refetch(),
      refetchers.current.tagsQuery.refetch(),
    ]);
  }, []);

  return { active, catalogQuery, refresh, server, session, sessionQuery, tagsQuery };
}
