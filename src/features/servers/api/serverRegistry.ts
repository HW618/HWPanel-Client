import type { ServerInput, ServerRecord } from '@/core/servers';
import { CredentialVault, ServerRegistry, SqliteServerStore } from '@/core/servers';
import { getServerDatabase } from '@/core/servers/database';
import { secureStoreAdapter } from '@/core/servers/secureStore';

let registryPromise: Promise<ServerRegistry> | null = null;
const vault = new CredentialVault(secureStoreAdapter);

/** The single credential vault instance shared by every server session. */
export function getServerVault(): CredentialVault {
  return vault;
}

/** Lazily opens SQLite and wires the one registry used by the app. */
export function getServerRegistry(): Promise<ServerRegistry> {
  if (!registryPromise) {
    registryPromise = getServerDatabase()
      .then(
        (db) =>
          new ServerRegistry({
            store: new SqliteServerStore(db),
            vault,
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

export async function getServer(id: string): Promise<ServerRecord | null> {
  return (await getServerRegistry()).get(id);
}

export interface ServerSecrets {
  apiKey?: string;
  login?: { username: string; password: string };
  /** Decrypted CookieJar snapshot; never log this value. */
  session?: Record<string, string>;
}

/** Loads decrypted credentials for edit prefilling / reconnect. */
export async function loadServerSecrets(id: string): Promise<ServerSecrets> {
  const [apiKey, login, rawSession] = await Promise.all([
    vault.getApiKey(id),
    vault.getLogin(id),
    vault.getSession(id),
  ]);

  let session: Record<string, string> | undefined;
  if (rawSession != null) {
    try {
      const parsed: unknown = JSON.parse(rawSession);
      if (typeof parsed === 'object' && parsed !== null) {
        session = Object.fromEntries(
          Object.entries(parsed).filter((entry): entry is [string, string] => {
            return typeof entry[1] === 'string';
          }),
        );
      }
    } catch {
      session = undefined;
    }
  }

  return { apiKey: apiKey ?? undefined, login: login ?? undefined, session };
}

export async function saveServerSecrets(id: string, secrets: ServerSecrets): Promise<void> {
  if (secrets.apiKey != null) {
    await vault.setApiKey(id, secrets.apiKey);
  }
  if (secrets.login != null) {
    await vault.setLogin(id, secrets.login);
  }
  if (secrets.session != null) {
    await vault.setSession(id, JSON.stringify(secrets.session));
  }
}

export async function saveServerSession(
  id: string,
  session: Record<string, string>,
): Promise<void> {
  await vault.setSession(id, JSON.stringify(session));
}

export async function updateServerProbe(
  id: string,
  probe: { panelVersion?: string; hostname?: string },
): Promise<ServerRecord> {
  return (await getServerRegistry()).updateProbe(id, probe);
}
