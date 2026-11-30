import { CredentialVault, type SecureStoreAdapter } from '../CredentialVault';

class MapAdapter implements SecureStoreAdapter {
  readonly values = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async deleteItem(key: string): Promise<void> {
    this.values.delete(key);
  }
}

const SERVER = 'srv-1';

describe('CredentialVault', () => {
  it('stores credentials only under the hwp.<serverId>.<kind> keys', async () => {
    const adapter = new MapAdapter();
    const vault = new CredentialVault(adapter);

    await vault.setApiKey(SERVER, 'secret-key');
    await vault.setLogin(SERVER, { password: 'pw', username: 'admin' });
    await vault.setSession(SERVER, 'cookie');

    expect([...adapter.values.keys()].sort()).toEqual([
      'hwp.srv-1.apiKey',
      'hwp.srv-1.password',
      'hwp.srv-1.session',
      'hwp.srv-1.username',
    ]);
  });

  it('reads back api key, login and session values', async () => {
    const vault = new CredentialVault(new MapAdapter());

    await vault.setApiKey(SERVER, 'secret-key');
    await vault.setLogin(SERVER, { password: 'pw', username: 'admin' });
    await vault.setSession(SERVER, 'cookie');

    expect(await vault.getApiKey(SERVER)).toBe('secret-key');
    expect(await vault.getLogin(SERVER)).toEqual({ password: 'pw', username: 'admin' });
    expect(await vault.getSession(SERVER)).toBe('cookie');
  });

  it('clears every kind when a server is deleted', async () => {
    const adapter = new MapAdapter();
    const vault = new CredentialVault(adapter);
    await vault.setApiKey(SERVER, 'secret-key');
    await vault.setLogin(SERVER, { password: 'pw', username: 'admin' });
    await vault.setSession(SERVER, 'cookie');

    await vault.deleteAll(SERVER);

    expect(adapter.values.size).toBe(0);
    expect(await vault.getApiKey(SERVER)).toBeNull();
    expect(await vault.getLogin(SERVER)).toBeNull();
  });

  it('clears the previous auth mode on a mode switch', async () => {
    const adapter = new MapAdapter();
    const vault = new CredentialVault(adapter);
    await vault.setApiKey(SERVER, 'secret-key');
    await vault.setLogin(SERVER, { password: 'pw', username: 'admin' });
    await vault.setSession(SERVER, 'cookie');

    await vault.clearForModeChange(SERVER, 'password');
    expect(await vault.getApiKey(SERVER)).toBeNull();
    expect(await vault.getLogin(SERVER)).toEqual({ password: 'pw', username: 'admin' });

    await vault.clearForModeChange(SERVER, 'api-key');
    expect(await vault.getLogin(SERVER)).toBeNull();
    expect(await vault.getSession(SERVER)).toBeNull();
  });

  it('does not leak credentials across servers', async () => {
    const vault = new CredentialVault(new MapAdapter());
    await vault.setApiKey('a', 'key-a');
    await vault.setApiKey('b', 'key-b');

    await vault.deleteAll('a');

    expect(await vault.getApiKey('a')).toBeNull();
    expect(await vault.getApiKey('b')).toBe('key-b');
  });
});
