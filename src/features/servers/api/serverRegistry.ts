import type { ServerInput, ServerRecord } from '@/core/servers';
import { CredentialVault, ServerRegistry, SqliteServerStore } from '@/core/servers';
import { getServerDatabase } from '@/core/servers/database';
import { secureStoreAdapter } from '@/core/servers/secureStore';

let registryPromise: Promise<ServerRegistry> | null = null;

/** Lazily opens SQLite and wires the one registry used by the app. */
export function getServerRegistry(): Promise<ServerRegistry> {
  if (!registryPromise) {
    registryPromise = getServerDatabase()
      .then(
        (db) =>
          new ServerRegistry({
            store: new SqliteServerStore(db),
            vault: new CredentialVault(secureStoreAdapter),
          }),
      )
      .catch((error: unknown) => {
        // Allow the error-state retry button to reopen the database.
        registryPromise = null;
        throw error;
      });
  }
  return registryPromise;
}

export async function listServers(): Promise<ServerRecord[]> {
  return (await getServerRegistry()).list();
}

export async function createServer(
  input: ServerInput,
  options?: { isDefault?: boolean },
): Promise<ServerRecord> {
  return (await getServerRegistry()).create(input, options);
}

export async function updateServer(id: string, input: ServerInput): Promise<ServerRecord> {
  return (await getServerRegistry()).update(id, input);
}

export async function removeServer(id: string): Promise<void> {
  await (await getServerRegistry()).remove(id);
}

export async function setDefaultServer(id: string): Promise<void> {
  await (await getServerRegistry()).setDefault(id);
}

export async function clearDefaultServer(id: string): Promise<void> {
  await (await getServerRegistry()).clearDefault(id);
}

export async function markServerSeen(id: string): Promise<void> {
  await (await getServerRegistry()).markSeen(id);
}

export const SERVERS_QUERY_KEY = ['servers', 'list'] as const;
