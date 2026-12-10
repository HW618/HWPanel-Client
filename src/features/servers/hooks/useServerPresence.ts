import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { ServerRecord } from '@/core/servers/types';

import { probeServer } from '../api/presence';
import { markServerSeen } from '../api/serverRegistry';

export type PresenceStatus = 'online' | 'offline' | 'checking';

export interface PresenceSnapshot {
  status: PresenceStatus;
  checkedAt?: string;
}

const PROBE_INTERVAL_MS = 30_000;
const SEEN_PERSIST_INTERVAL_MS = 60_000;

/**
 * Probes every saved server on mount and every 30s while the list is visible
 * (contracts/local/server-registry.md §5). `lastSeenAt` persistence is
 * throttled so a 30s poll does not hammer SQLite.
 */
export function useServerPresence(servers: readonly ServerRecord[], enabled: boolean) {
  const [presence, setPresence] = useState<Record<string, PresenceSnapshot>>({});
  const serversRef = useRef(servers);
  serversRef.current = servers;
  const lastPersisted = useRef<Record<string, number>>({});
  const signature = servers
    .map((server) => `${server.id}|${server.endpoint}|${server.allowSelfSigned}`)
    .join(',');

  useEffect(() => {
    if (!enabled || !signature) {
      return;
    }

    let cancelled = false;

    const checkAll = async () => {
      if (AppState.currentState !== 'active') {
        return;
      }
      const targets = serversRef.current;
      await Promise.all(
        targets.map(async (server) => {
          const online = await probeServer(server.endpoint, {
            allowSelfSigned: server.allowSelfSigned,
            entrance: server.entrance,
          });
          if (cancelled) {
            return;
          }

          setPresence((current) => ({
            ...current,
            [server.id]: {
              checkedAt: new Date().toISOString(),
              status: online ? 'online' : 'offline',
            },
          }));

          if (online) {
            const now = Date.now();
            const last = lastPersisted.current[server.id] ?? 0;
            if (now - last >= SEEN_PERSIST_INTERVAL_MS) {
              lastPersisted.current[server.id] = now;
              await markServerSeen(server.id).catch(() => undefined);
            }
          }
        }),
      );
    };

    void checkAll();
    const timer = setInterval(() => {
      void checkAll();
    }, PROBE_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void checkAll();
      }
    });

    return () => {
      cancelled = true;
      clearInterval(timer);
      subscription.remove();
    };
  }, [enabled, signature]);

  return {
    presence: (serverId: string): PresenceSnapshot => presence[serverId] ?? { status: 'checking' },
  };
}
