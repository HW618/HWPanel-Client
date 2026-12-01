import { QueryClient } from '@tanstack/react-query';

/**
 * TODO(T06): add the per-server query partition when the first authenticated
 * feature lands. Every queryKey must start with `serverId`
 * (docs/architecture.md §3).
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
