import { useQuery } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';

import { SERVERS_QUERY_KEY, listServers } from '../api/serverRegistry';

/**
 * The single "current panel" shared by server-scoped feature pages (docs/prd.md §3.2).
 * Server switches do not carry route params, so the selection is kept in a tiny
 * external store; every queryKey still starts with this serverId so caches
 * never mix panels.
 */
let activeId: string | null = null;
const listeners = new Set<() => void>();

export function getActiveServerId(): string | null {
  return activeId;
}

export function setActiveServerId(id: string): void {
  if (id === activeId) {
    return;
  }
  activeId = id;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useActiveServerId(paramId?: string): string {
  const saved = useSyncExternalStore(subscribe, getActiveServerId, getActiveServerId);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });
  const servers = serversQuery.data ?? [];

  useEffect(() => {
    if (getActiveServerId() == null && paramId) {
      setActiveServerId(paramId);
    }
  }, [paramId]);

  return saved ?? (paramId || (servers.find((server) => server.isDefault) ?? servers[0])?.id || '');
}
