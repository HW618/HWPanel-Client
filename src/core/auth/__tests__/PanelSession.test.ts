import type { SecureStoreAdapter } from '@/core/servers';
import { CredentialVault } from '@/core/servers';
import type {
  NativeHttpRequest,
  NativeHttpResponse,
  TransportRuntime,
} from '@/core/transport/nativeTransport';
import type { PanelEndpoint } from '@/core/transport/types';

import { PanelSession } from '../PanelSession';

const ENDPOINT: PanelEndpoint = {
  allowSelfSigned: false,
  host: 'panel.example.com',
  port: 8443,
  scheme: 'https',
};

class MemoryAdapter implements SecureStoreAdapter {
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

function envelope(data: unknown, code = 200, message = 'success'): NativeHttpResponse {
  return {
    body: JSON.stringify({ code, data, message }),
    headers: {},
    setCookieHeaders: [],
    status: 200,
  };
}

function runtimeWith(
  handler: (path: string) => NativeHttpResponse | Promise<NativeHttpResponse>,
): TransportRuntime & { paths: string[] } {
  const paths: string[] = [];
  return {
    paths,
    async request(input: NativeHttpRequest) {
      const path = new URL(input.url).pathname.replace(/^\/api\/v2/, '');
      paths.push(path);
      return handler(path);
    },
    async setAllowSelfSigned() {
      return undefined;
    },
  };
}

async function makeSession(
  authMode: 'api-key' | 'password',
  setup: (vault: CredentialVault, adapter: MemoryAdapter) => Promise<void>,
  runtime: TransportRuntime,
) {
  const adapter = new MemoryAdapter();
  const vault = new CredentialVault(adapter);
  await setup(vault, adapter);
  const session = await PanelSession.create({
    authMode,
    endpoint: ENDPOINT,
    runtime,
    serverId: 'srv-1',
    vault,
  });
  return { adapter, session };
}

describe('PanelSession', () => {
  it('signs API-Key requests from the vault', async () => {
    const runtime = runtimeWith(() => envelope({ ok: true }));
    const { session } = await makeSession(
      'api-key',
      async (vault) => {
        await vault.setApiKey('srv-1', 'key-123');
      },
      runtime,
    );

    const result = await session.request({ method: 'GET', path: '/dashboard/base/os' });

    expect(result.ok).toBe(true);
    expect(runtime.paths).toEqual(['/dashboard/base/os']);
  });

  it('re-logs in once on 401, stores the new cookie and retries the request', async () => {
    let calls = 0;
    const runtime = runtimeWith((path) => {
      if (path === '/core/auth/login') {
        return {
          ...envelope({ name: 'admin' }),
          setCookieHeaders: ['session=new; Path=/', 'pcsrftoken=' + 'csrf-2; Path=/'],
        };
      }
      calls += 1;
      return calls === 1 ? envelope(null, 401, 'session expired') : envelope({ hostname: 'prod' });
    });
    const { adapter, session } = await makeSession(
      'password',
      async (vault) => {
        await vault.setLogin('srv-1', { password: 'pw', username: 'admin' });
        await vault.setSession('srv-1', JSON.stringify({ pcsrftoken: 'old', session: 'old' }));
      },
      runtime,
    );

    const result = await session.request({ method: 'GET', path: '/dashboard/base/os' });

    expect(result.ok).toBe(true);
    expect(runtime.paths).toEqual([
      '/dashboard/base/os',
      '/core/auth/setting',
      '/core/auth/login',
      '/core/auth/current',
      '/settings/search',
      '/dashboard/base/os',
      '/dashboard/base/os',
    ]);
    expect(JSON.parse(adapter.values.get('hwp.srv-1.session') ?? '{}')).toMatchObject({
      pcsrftoken: 'csrf-2',
      session: 'new',
    });
  });

  it('surfaces MFA-required re-login without retrying the original request', async () => {
    let calls = 0;
    const runtime = runtimeWith((path) => {
      if (path === '/core/auth/setting') {
        return envelope({ captchaEnabled: false, mfaEnabled: true });
      }
      if (path === '/core/auth/login') {
        return envelope({ name: 'admin' });
      }
      calls += 1;
      return envelope(null, 401, 'session expired');
    });
    const { session } = await makeSession(
      'password',
      async (vault) => {
        await vault.setLogin('srv-1', { password: 'pw', username: 'admin' });
        await vault.setSession('srv-1', JSON.stringify({ session: 'old' }));
      },
      runtime,
    );

    const result = await session.request({ method: 'GET', path: '/dashboard/base/os' });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('mfa');
    }
    expect(calls).toBe(1);
  });

  it('clears the dead session when no stored login can re-login', async () => {
    const runtime = runtimeWith(() => envelope(null, 401, 'session expired'));
    const { adapter, session } = await makeSession(
      'password',
      async (vault) => {
        await vault.setSession('srv-1', JSON.stringify({ session: 'old' }));
      },
      runtime,
    );

    const result = await session.request({ method: 'GET', path: '/dashboard/base/os' });

    expect(result.ok).toBe(false);
    expect(adapter.values.has('hwp.srv-1.session')).toBe(false);
  });

  it('clears the dead session but keeps login credentials when re-login is rejected', async () => {
    const runtime = runtimeWith((path) => {
      if (path === '/core/auth/setting') {
        return envelope({ captchaEnabled: false, mfaEnabled: false });
      }
      if (path === '/core/auth/login') {
        return envelope(null, 401, 'invalid credentials');
      }
      return envelope(null, 401, 'session expired');
    });
    const { adapter, session } = await makeSession(
      'password',
      async (vault) => {
        await vault.setLogin('srv-1', { password: 'stale', username: 'admin' });
        await vault.setSession('srv-1', JSON.stringify({ session: 'old' }));
      },
      runtime,
    );

    const result = await session.request({ method: 'GET', path: '/dashboard/base/os' });

    expect(result.ok).toBe(false);
    expect(adapter.values.has('hwp.srv-1.session')).toBe(false);
    expect(adapter.values.get('hwp.srv-1.username')).toBe('admin');
    expect(adapter.values.get('hwp.srv-1.password')).toBe('stale');
  });

  it('does not repeat a failed silent re-login on every request', async () => {
    const runtime = runtimeWith((path) => {
      if (path === '/core/auth/setting') {
        return envelope({ captchaEnabled: false, mfaEnabled: false });
      }
      if (path === '/core/auth/login') {
        return envelope(null, 401, 'invalid credentials');
      }
      return envelope(null, 401, 'session expired');
    });
    const { session } = await makeSession(
      'password',
      async (vault) => {
        await vault.setLogin('srv-1', { password: 'stale', username: 'admin' });
      },
      runtime,
    );

    const first = await session.request({ method: 'GET', path: '/dashboard/base/os' });
    const second = await session.request({ method: 'GET', path: '/dashboard/base/os' });

    expect(first.ok).toBe(false);
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.error.kind).toBe('auth');
    }
    expect(runtime.paths.filter((path) => path === '/core/auth/login')).toHaveLength(1);
  });

  it('retries silent re-login once the failure cooldown expires', async () => {
    let allowLogin = false;
    let sessionValid = false;
    const runtime = runtimeWith((path) => {
      if (path === '/core/auth/setting') {
        return envelope({ captchaEnabled: false, mfaEnabled: false });
      }
      if (path === '/core/auth/login') {
        if (!allowLogin) {
          return envelope(null, 401, 'invalid credentials');
        }
        sessionValid = true;
        return {
          ...envelope({ name: 'admin' }),
          setCookieHeaders: ['session=new; Path=/', 'pcsrftoken=csrf-2; Path=/'],
        };
      }
      if (path === '/core/auth/current' || path === '/settings/search') {
        return envelope({});
      }
      return sessionValid
        ? envelope({ hostname: 'prod' })
        : envelope(null, 401, 'session expired');
    });
    const { session } = await makeSession(
      'password',
      async (vault) => {
        await vault.setLogin('srv-1', { password: 'pw', username: 'admin' });
      },
      runtime,
    );
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    try {
      const first = await session.request({ method: 'GET', path: '/dashboard/base/os' });
      expect(first.ok).toBe(false);
      expect(runtime.paths.filter((path) => path === '/core/auth/login')).toHaveLength(1);

      allowLogin = true;
      const latched = await session.request({ method: 'GET', path: '/dashboard/base/os' });
      expect(latched.ok).toBe(false);
      expect(runtime.paths.filter((path) => path === '/core/auth/login')).toHaveLength(1);

      now.mockReturnValue(1_000_000 + 60_000);
      const recovered = await session.request({ method: 'GET', path: '/dashboard/base/os' });
      expect(recovered.ok).toBe(true);
      expect(runtime.paths.filter((path) => path === '/core/auth/login')).toHaveLength(2);
    } finally {
      now.mockRestore();
    }
  });
});
