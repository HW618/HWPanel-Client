import type { PanelError } from '@/contracts/errors';
import { createPanelError } from '@/core/errors/catalogue';
import type { CredentialVault } from '@/core/servers';
import { CookieJar } from '@/core/transport/cookieJar';
import { createPanelTransport } from '@/core/transport/createPanelTransport';
import type { TransportOutcome } from '@/core/transport/envelope';
import type { TransportRuntime } from '@/core/transport/nativeTransport';
import type {
  OpenLogStreamRequest,
  OpenWebSocketRequest,
  PanelEndpoint,
  PanelSocket,
  PanelTransport,
  TransportRequest,
} from '@/core/transport/types';

import { ConnectionAttempt } from './ConnectionAttempt';

export interface PanelSessionOptions {
  endpoint: PanelEndpoint;
  authMode: 'api-key' | 'password';
  serverId: string;
  vault: CredentialVault;
  runtime?: TransportRuntime;
}

/**
 * Authenticated client for one saved server. Password sessions are restored
 * from the encrypted cookie snapshot; a 401 triggers exactly one silent
 * re-login when the vault still holds username/password.
 *
 * Interactive challenges (captcha / MFA) cannot be solved in the background:
 * they are returned as `captcha` / `mfa` errors so the UI can prompt and then
 * replace the session through the connection flow.
 */
export class PanelSession {
  private transport: PanelTransport;
  private reloginPromise: Promise<ReloginOutcome> | null = null;
  private reloginFailure: { error: PanelError; retryAt: number } | null = null;

  private constructor(
    private readonly options: PanelSessionOptions,
    transport: PanelTransport,
  ) {
    this.transport = transport;
  }

  static async create(options: PanelSessionOptions): Promise<PanelSession> {
    const [apiKey, rawSession] = await Promise.all([
      options.authMode === 'api-key' ? options.vault.getApiKey(options.serverId) : null,
      options.authMode === 'password' ? options.vault.getSession(options.serverId) : null,
    ]);

    const cookieJar = CookieJar.fromSnapshot(parseSession(rawSession));
    const transport = createPanelTransport(options.endpoint, {
      apiKey: apiKey ?? undefined,
      authMode: options.authMode,
      cookieJar,
      entrance: options.endpoint.entrance,
      runtime: options.runtime,
    });
    return new PanelSession(options, transport);
  }

  /** Trust/auth context this session was opened with (no secrets). */
  get endpoint(): PanelEndpoint {
    return this.options.endpoint;
  }

  /** WebSocket on the same auth/TLS context; used for the process stream. */
  openWebSocket(request: OpenWebSocketRequest): Promise<PanelSocket> {
    return this.transport.openWebSocket(request);
  }

  /** SSE log lines for containers/compose (contracts/api/container.md §4). */
  openLogStream(request: OpenLogStreamRequest): Promise<AsyncGenerator<string>> {
    return this.transport.openLogStream(request);
  }

  async request<T>(request: TransportRequest): Promise<TransportOutcome<T>> {
    const first = await this.transport.request<T>(request);
    if (first.ok || first.error.kind !== 'auth' || this.options.authMode !== 'password') {
      return first;
    }

    const relogin = await this.relogin();
    if (!relogin.ok) {
      return failure(relogin.error);
    }
    return this.transport.request<T>(request);
  }

  private async relogin(): Promise<ReloginOutcome> {
    // A failed silent login cannot heal by itself (wrong password, MFA newly
    // enabled, IP blocked), so remember it briefly instead of posting a fresh
    // login attempt on every 5s poll. The latch expires so a temporary panel,
    // TLS, captcha or MFA failure cannot keep the session unusable for good;
    // network/timeout failures are retryable immediately.
    if (this.reloginFailure != null) {
      if (Date.now() < this.reloginFailure.retryAt) {
        return { error: this.reloginFailure.error, ok: false };
      }
      this.reloginFailure = null;
    }
    if (this.reloginPromise != null) {
      return this.reloginPromise;
    }
    this.reloginPromise = this.performRelogin()
      .then((outcome) => {
        if (!outcome.ok && !isTransient(outcome.error.kind)) {
          this.reloginFailure = {
            error: outcome.error,
            retryAt: Date.now() + RELOGIN_FAILURE_COOLDOWN_MS,
          };
        } else if (outcome.ok) {
          this.reloginFailure = null;
        }
        return outcome;
      })
      .finally(() => {
        this.reloginPromise = null;
      });
    return this.reloginPromise;
  }

  private async performRelogin(): Promise<ReloginOutcome> {
    const login = await this.options.vault.getLogin(this.options.serverId);
    if (login == null) {
      // The stored cookie is dead and no silent re-login is possible; drop it
      // so cold starts stop restoring expired credential material.
      await this.options.vault.clearSession(this.options.serverId);
      return {
        error: createPanelError({ kind: 'auth', copyKey: 'authSessionExpired' }),
        ok: false,
      };
    }

    const attempt = new ConnectionAttempt({
      authMode: 'password',
      endpoint: this.options.endpoint,
      password: login.password,
      runtime: this.options.runtime,
      username: login.username,
    });
    const result = await attempt.login();

    if (result.status === 'ok') {
      const session = attempt.session;
      if (session != null) {
        await this.options.vault.setSession(this.options.serverId, JSON.stringify(session));
      }
      this.transport = createPanelTransport(this.options.endpoint, {
        authMode: 'password',
        cookieJar: attempt.cookieJar,
        entrance: this.options.endpoint.entrance,
        runtime: this.options.runtime,
      });
      return { ok: true };
    }

    if (result.status === 'error') {
      if (!isTransient(result.error.kind)) {
        await this.options.vault.clearSession(this.options.serverId);
      }
      return { error: result.error, ok: false };
    }

    // Captcha/MFA now stand between this client and a session; the stored
    // cookie already answered 401, so clear it and keep only the login.
    await this.options.vault.clearSession(this.options.serverId);
    return {
      error: createPanelError({ kind: result.status === 'captcha' ? 'captcha' : 'mfa' }),
      ok: false,
    };
  }
}

function parseSession(raw: string | null): unknown {
  if (raw == null) {
    return null;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

const RELOGIN_FAILURE_COOLDOWN_MS = 60_000;

type ReloginOutcome = { ok: true } | { ok: false; error: PanelError };

function isTransient(kind: PanelError['kind']): boolean {
  return kind === 'network' || kind === 'timeout';
}

function failure(error: PanelError): TransportOutcome<never> {
  return { envelope: null, error, ok: false, status: null };
}
