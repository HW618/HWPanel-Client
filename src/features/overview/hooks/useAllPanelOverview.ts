import { useQueries } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import type { ServerRecord } from '@/core/servers/types';
import { useOverviewPollMs } from '@/core/preferences/preferences';
import { usePollingGate } from '@/core/query/polling';
import { serverConnectionKeys } from '@/features/servers/api/serverConnectionCache';
import { openServerSessionForRecord } from '@/features/servers/api/session';

import { fetchSnapshot, overviewKeys } from '../api/overview';
import { loadStoredSnapshot, saveStoredSnapshot } from '../api/snapshotStore';
import type { ResourceSnapshot } from '../api/types';

export interface AllPanelOverviewRow {
  error: unknown;
  loading: boolean;
  server: ServerRecord;
  snapshot: ResourceSnapshot | undefined;
}

/**
 * Opens cached sessions and fetches one lightweight resource snapshot per
 * panel. Query keys match the single-panel overview so the cache is reused
 * when the user drills into a panel.
 */
export function useAllPanelOverview(
  servers: readonly ServerRecord[],
  focused: boolean,
): { refresh: () => Promise<void>; rows: AllPanelOverviewRow[] } {
  const pollMs = useOverviewPollMs();
  const active = usePollingGate(focused);
  const sessionQueries = useQueries({
    queries: servers.map((server) => ({
      enabled: active && server.id.length > 0,
      queryFn: () => openServerSessionForRecord(server),
      queryKey: serverConnectionKeys.session(server.id),
      retry: false,
      staleTime: Infinity,
    })),
  });

  const storedQueries = useQueries({
    queries: servers.map((server) => ({
      enabled: server.id.length > 0,
      queryFn: () => loadStoredSnapshot(server.id, 'all'),
      queryKey: [server.id, 'overview', 'snapshot-stored', 'all'] as const,
      retry: false,
      staleTime: Infinity,
    })),
  });

  const snapshotQueries = useQueries({
    queries: servers.map((server, index) => {
      const session = sessionQueries[index]?.data ?? null;
      return {
        enabled: active && session != null,
        placeholderData: storedQueries[index]?.data ?? undefined,
        queryFn: async () => {
          const snapshot = await fetchSnapshot(session!, {});
          void saveStoredSnapshot(server.id, 'all', snapshot).catch(() => undefined);
          return snapshot;
        },
        queryKey: overviewKeys.snapshot(server.id),
        refetchInterval: active ? pollMs : false,
        retry: false,
        staleTime: 0,
      };
    }),
  });

  const snapshotRef = useRef(snapshotQueries);
  snapshotRef.current = snapshotQueries;
  const refresh = useCallback(async () => {
    await Promise.all(snapshotRef.current.map((query) => query.refetch()));
  }, []);

  return {
    refresh,
    rows: servers.map((server, index) => {
      const sessionQuery = sessionQueries[index];
      const snapshotQuery = snapshotQueries[index];
      const error = sessionQuery?.error ?? snapshotQuery?.error ?? null;
      return {
        error,
        loading:
          error == null && (sessionQuery?.isPending === true || snapshotQuery?.isPending === true),
        server,
        snapshot: snapshotQuery?.data,
      };
    }),
  };
}
