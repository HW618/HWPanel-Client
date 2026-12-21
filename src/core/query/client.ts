import { QueryClient } from '@tanstack/react-query';

import { QUERY_GC_MS, QUERY_STALE_MS } from './policy';

/**
 * App-wide query client defaults. Query keys are partitioned by `serverId` at
 * each call site (docs/architecture.md §3); this client only sets defaults.
 * Live queries override `staleTime: 0`; list and detail screens inherit the
 * cache window so a page switch reuses data before it refetches.
 */
export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        gcTime: QUERY_GC_MS,
        retry: 1,
        staleTime: QUERY_STALE_MS,
      },
    },
  });
}
