import type { PanelError } from '@/contracts/errors';
import { createPanelError } from '@/core/errors/catalogue';
import { CookieJar } from '@/core/transport/cookieJar';
import { createPanelTransport } from '@/core/transport/createPanelTransport';
import type { TransportRuntime } from '@/core/transport/nativeTransport';
import type { PanelEndpoint, PanelTransport } from '@/core/transport/types';

import { parseCaptchaChallenge, parseHostname, parseLoginPolicy, parsePanelVersion } from './parse';
import {
  encryptLoginPassword,
  LOGIN_KEY_COOKIE,
  type PasswordEncryptionDeps,
} from './passwordEncryption';
import type {
  CaptchaChallenge,
  ConnectTestResult,
  LoginPolicy,
  PasswordLoginResult,
} from './types';

export interface ConnectionAttemptOptions {
  endpoint: PanelEndpoint;
  authMode: 'api-key' | 'password';
  apiKey?: string;
  username?: string;
  password?: string;
  /** Decrypted `CredentialVault` session slot. Never log it. */
  sessionSnapshot?: unknown;
  /** Test seam; production uses the linked native module. */
  runtime?: TransportRuntime;
  /** Test seam for the login-password cipher; production uses expo-crypto. */
  randomBytes?: PasswordEncryptionDeps['randomBytes'];
}

const EMPTY_POLICY: LoginPolicy = { captchaEnabled: false, mfaEnabled: false };

/**
 * One interactive connection attempt: login/captcha/MFA state belongs to this
 * object so the form can retry without rebuilding credentials.
 *
 * Login/captcha/MFA shapes were verified against 1Panel v2.5.1 on 2026-11-30
 * (see contracts/api/auth.md).
 */
export class ConnectionAttempt {
  readonly cookieJar: CookieJar;
  private readonly transport: PanelTransport;
  private readonly options: ConnectionAttemptOptions;
  private policyCache: LoginPolicy | null = null;
  private captchaId: string | null = null;
  private mfaSession: string | null = null;

  constructor(options: ConnectionAttemptOptions) {
    this.options = options;
    this.cookieJar = CookieJar.fromSnapshot(options.sessionSnapshot);
    this.transport = createPanelTransport(options.endpoint, {
      apiKey: options.apiKey,
      authMode: options.authMode,
      cookieJar: this.cookieJar,
      entrance: options.endpoint.entrance,
      runtime: options.runtime,
    });
  }

  get session(): Record<string, string> | undefined {
    const snapshot = this.cookieJar.snapshot();
    return Object.keys(snapshot).length === 0 ? undefined : snapshot;
  }

  async testConnection(): Promise<ConnectTestResult> {
    if (this.options.authMode === 'api-key') {
      return this.testApiKey();
    }
    if (this.session != null) {
      return this.testSession();
    }
    return {
      ok: false,
      error: createPanelError({ kind: 'auth', copyKey: 'authSessionExpired' }),
    };
  }

  async fetchLoginPolicy(): Promise<LoginPolicy> {
    if (this.policyCache != null) {
      return this.policyCache;
    }
    const outcome = await this.transport.request<unknown>({
      method: 'GET',
      path: '/core/auth/setting',
    });
    // Policy is only a pre-render hint; the login response stays authoritative.
    this.policyCache = outcome.ok ? parseLoginPolicy(outcome.data) : EMPTY_POLICY;
    return this.policyCache;
  }

  async fetchCaptcha(): Promise<CaptchaChallenge | null> {
    const outcome = await this.transport.request<unknown>({
      method: 'GET',
      path: '/core/auth/captcha',
    });
    if (!outcome.ok) {
      return null;
    }
    const challenge = parseCaptchaChallenge(outcome.data);
    this.captchaId = challenge?.captchaId ?? null;
    return challenge;
  }

  /** Login step for username/password mode. */
  async login(input: { captchaCode?: string } = {}): Promise<PasswordLoginResult> {
    const policy = await this.fetchLoginPolicy();
    if (policy.captchaEnabled && (input.captchaCode == null || this.captchaId == null)) {
      const challenge = await this.fetchCaptcha();
      return challenge == null
        ? this.errorResult(
            createPanelError({ kind: 'captcha', upstreamMessage: 'captcha unavailable' }),
          )
        : { status: 'captcha', challenge };
    }

    // Verified on v2.5.1: language/authMethod/authSource are required; the
    // password field must be RSA+AES encrypted when the key cookie is present.
    let encryptedPassword: string;
    try {
      encryptedPassword = encryptLoginPassword(
        this.options.password ?? '',
        this.cookieJar.get(LOGIN_KEY_COOKIE),
        { randomBytes: this.options.randomBytes },
      );
    } catch {
      return this.errorResult(
        createPanelError({ kind: 'auth', upstreamMessage: 'login password encryption failed' }),
      );
    }
    const body: Record<string, string> = {
      authMethod: 'session',
      authSource: 'local',
      language: 'zh',
      name: this.options.username ?? '',
      password: encryptedPassword,
    };
    if (input.captchaCode != null) {
      body.captcha = input.captchaCode;
      body.captchaID = this.captchaId ?? '';
    }

    const outcome = await this.transport.request<unknown>({
      method: 'POST',
      path: '/core/auth/login',
      body,
    });

    if (!outcome.ok) {
      if (outcome.error.kind === 'captcha') {
        const challenge = await this.fetchCaptcha();
        return challenge == null
          ? { status: 'error', error: outcome.error }
          : { status: 'captcha', challenge };
      }
      if (outcome.error.kind === 'mfa') {
        return { status: 'mfa' };
      }
      return { status: 'error', error: outcome.error };
    }

    this.mfaSession = readMfaSession(outcome.data);
    if (policy.mfaEnabled || loginReportedMfa(outcome.data)) {
      return { status: 'mfa' };
    }
    return this.finishLogin();
  }

  /** Second step: POST /core/auth/mfalogin, then verify the session. */
  async submitMfa(code: string): Promise<PasswordLoginResult> {
    // Verified on v2.5.1: `{sessionId, code, authMethod}`.
    const outcome = await this.transport.request<unknown>({
      method: 'POST',
      path: '/core/auth/mfalogin',
      body: {
        authMethod: 'session',
        code,
        sessionId: this.mfaSession ?? '',
      },
    });
    if (!outcome.ok) {
      return { status: 'error', error: outcome.error };
    }
    return this.finishLogin();
  }

  /** Verifies an existing session without logging in again. */
  async testSession(): Promise<ConnectTestResult> {
    const outcome = await this.transport.request<unknown>({
      method: 'GET',
      path: '/core/auth/current',
    });
    if (!outcome.ok) {
      return { ok: false, error: outcome.error };
    }
    return this.finishProbe();
  }

  private async testApiKey(): Promise<ConnectTestResult> {
    if (this.options.apiKey == null || this.options.apiKey.length === 0) {
      return {
        ok: false,
        error: createPanelError({
          kind: 'auth',
          panelCode: 'ErrApiConfigKeyInvalid',
        }),
      };
    }

    const outcome = await this.transport.request<unknown>({
      method: 'GET',
      path: '/dashboard/base/os',
    });
    if (!outcome.ok) {
      return { ok: false, error: outcome.error };
    }

    const version = await this.probeVersion();
    return { ok: true, hostname: parseHostname(outcome.data), panelVersion: version };
  }

  private async finishLogin(): Promise<PasswordLoginResult> {
    const current = await this.transport.request<unknown>({
      method: 'GET',
      path: '/core/auth/current',
    });
    if (!current.ok) {
      return { status: 'error', error: current.error };
    }
    return { status: 'ok', result: await this.finishProbe() };
  }

  /** Version and hostname are best-effort; neither may block a connection. */
  private async finishProbe(): Promise<ConnectTestResult> {
    const version = await this.probeVersion();
    const hostname = await this.probeHostname();
    return { ok: true, hostname, panelVersion: version };
  }

  private async probeVersion(): Promise<string | undefined> {
    // Verified on v2.5.1: POST /settings/search with `{}` → data.systemVersion.
    const outcome = await this.transport.request<unknown>({
      method: 'POST',
      path: '/settings/search',
      body: {},
    });
    return outcome.ok ? parsePanelVersion(outcome.data) : undefined;
  }

  private async probeHostname(): Promise<string | undefined> {
    const outcome = await this.transport.request<unknown>({
      method: 'GET',
      path: '/dashboard/base/os',
    });
    return outcome.ok ? parseHostname(outcome.data) : undefined;
  }

  private errorResult(error: PanelError): PasswordLoginResult {
    return { status: 'error', error };
  }
}

function loginReportedMfa(data: unknown): boolean {
  if (typeof data !== 'object' || data === null) {
    return false;
  }
  const record = data as Record<string, unknown>;
  return record.mfaStatus === 'Enable' || record.mfaEnabled === true || record.enableMFA === true;
}

function readMfaSession(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) {
    return null;
  }
  const value = (data as Record<string, unknown>).mfaSession;
  return typeof value === 'string' && value.length > 0 ? value : null;
}
