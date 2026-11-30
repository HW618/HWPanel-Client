import { useQuery } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';

import { SERVERS_QUERY_KEY, listServers } from '../api/serverRegistry';

/**
 * The single "current panel" shared by Tab 1–4 (docs/prd.md §3.2). Tab
 * switches do not carry route params, so the selection is kept in a tiny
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

function getSnapshot(): string | null {
  return activeId;
}

/**
 * Resolve the server for a tab: an explicit route param wins and becomes the
 * new current panel; otherwise fall back to the last selection, then the
 * default panel, then the first registered one.
 */
export function useActiveServerId(paramId?: string): string {
  const saved = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const serversQuery = useQuery({ queryKey: SERVERS_QUERY_KEY, queryFn: listServers });
  const servers = serversQuery.data ?? [];

  useEffect(() => {
    if (paramId != null && paramId.length > 0) {
      setActiveServerId(paramId);
    }
  }, [paramId]);

  if (paramId != null && paramId.length > 0) {
    return paramId;
  }
  if (saved != null && (servers.length === 0 || servers.some((server) => server.id === saved))) {
    return saved;
  }
  return (servers.find((server) => server.isDefault) ?? servers[0])?.id ?? '';
}
