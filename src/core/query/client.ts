import { QueryClient } from '@tanstack/react-query';

/**
 * App-wide query client defaults. Query keys are partitioned by `serverId` at
 * each call site (docs/architecture.md §3); this client only sets defaults.
 */
export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        staleTime: 5_000,
      },
    },
  });
}
