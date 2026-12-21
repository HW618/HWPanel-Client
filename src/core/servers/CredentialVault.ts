import type { ServerAuthMode } from './types';

export interface SecureStoreAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

export type CredentialKind = 'apiKey' | 'username' | 'password' | 'session';

const KINDS: readonly CredentialKind[] = ['apiKey', 'username', 'password', 'session'];

export interface LoginCredentials {
  username: string;
  password: string;
}

/**
 * Credentials live only in Keychain / Keystore (contracts/local/credential-vault.md).
 * The vault is the only module allowed to build `hwp.<serverId>.<kind>` keys.
 */
export class CredentialVault {
  constructor(private readonly adapter: SecureStoreAdapter) {}

  private key(serverId: string, kind: CredentialKind): string {
    return `hwp.${serverId}.${kind}`;
  }

  private async read(serverId: string, kind: CredentialKind): Promise<string | null> {
    return this.adapter.getItem(this.key(serverId, kind));
  }

  private async write(serverId: string, kind: CredentialKind, value: string): Promise<void> {
    await this.adapter.setItem(this.key(serverId, kind), value);
  }

  async getApiKey(serverId: string): Promise<string | null> {
    return this.read(serverId, 'apiKey');
  }

  async setApiKey(serverId: string, apiKey: string): Promise<void> {
    await this.write(serverId, 'apiKey', apiKey);
  }

  async getLogin(serverId: string): Promise<LoginCredentials | null> {
    const [username, password] = await Promise.all([
      this.read(serverId, 'username'),
      this.read(serverId, 'password'),
    ]);
    if (username === null || password === null) {
      return null;
    }
    return { password, username };
  }

  async setLogin(serverId: string, credentials: LoginCredentials): Promise<void> {
    await Promise.all([
      this.write(serverId, 'username', credentials.username),
      this.write(serverId, 'password', credentials.password),
    ]);
  }

  async getSession(serverId: string): Promise<string | null> {
    return this.read(serverId, 'session');
  }

  async setSession(serverId: string, session: string): Promise<void> {
    await this.write(serverId, 'session', session);
  }

  /** Drops the dead cookie snapshot; stored login credentials stay for re-login. */
  async clearSession(serverId: string): Promise<void> {
    await this.adapter.deleteItem(this.key(serverId, 'session'));
  }

  /**
   * Address/auth updates keep the server id but must not keep credentials that
   * belong to the previous auth mode (credential-vault.md §3.4).
   */
  async clearForModeChange(serverId: string, nextMode: ServerAuthMode): Promise<void> {
    const stale: readonly CredentialKind[] =
      nextMode === 'password' ? ['apiKey'] : ['username', 'password', 'session'];
    await Promise.all(stale.map((kind) => this.adapter.deleteItem(this.key(serverId, kind))));
  }

  /** Removal must clear every kind before the metadata row disappears. */
  async deleteAll(serverId: string): Promise<void> {
    await Promise.all(KINDS.map((kind) => this.adapter.deleteItem(this.key(serverId, kind))));
  }
}
