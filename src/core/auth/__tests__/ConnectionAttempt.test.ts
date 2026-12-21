// i18n-allow-cjk-file -- assertions exercise the zh-CN error catalogue.
import { constants, createDecipheriv, generateKeyPairSync, privateDecrypt } from 'node:crypto';

import type {
  NativeHttpRequest,
  NativeHttpResponse,
  TransportRuntime,
} from '@/core/transport/nativeTransport';
import { CookieJar } from '@/core/transport/cookieJar';
import type { PanelEndpoint } from '@/core/transport/types';

import { ConnectionAttempt } from '../ConnectionAttempt';
import { parseCaptchaChallenge, parseLoginPolicy, parsePanelVersion } from '../parse';

const ENDPOINT: PanelEndpoint = {
  allowSelfSigned: false,
  entrance: 'secret',
  host: 'panel.example.com',
  port: 8443,
  scheme: 'https',
};

interface Recorded extends NativeHttpRequest {
  path: string;
}

function runtimeWith(
  handler: (request: Recorded) => NativeHttpResponse | Promise<NativeHttpResponse>,
): TransportRuntime & { requests: Recorded[] } {
  const requests: Recorded[] = [];
  return {
    requests,
    async request(input) {
      const url = new URL(input.url);
      const path = url.pathname.replace(/^\/api\/v2/, '');
      const recorded = { ...input, path };
      requests.push(recorded);
      return handler(recorded);
    },
    async setAllowSelfSigned() {
      return undefined;
    },
  };
}

function envelope(data: unknown, code = 200, message = 'success'): NativeHttpResponse {
  return {
    body: JSON.stringify({ code, data, message }),
    headers: { 'content-type': 'application/json' },
    setCookieHeaders: [],
    status: 200,
  };
}

function bodyOf(request: Recorded): Record<string, unknown> {
  return request.body == null ? {} : (JSON.parse(request.body) as Record<string, unknown>);
}

function deterministicRandom(): (count: number) => Uint8Array {
  let seed = 0;
  return (count) => {
    const bytes = new Uint8Array(count);
    for (let index = 0; index < count; index += 1) {
      seed = (seed * 31 + 7) % 256;
      bytes[index] = seed;
    }
    return bytes;
  };
}

function decryptPassword(encrypted: string, privateKey: string): string {
  const [rsa, iv, body] = encrypted.split(':');
  const nonce = privateDecrypt(
    { key: privateKey, padding: constants.RSA_PKCS1_PADDING },
    Buffer.from(rsa as string, 'base64'),
  ).toString('utf8');
  expect(nonce).toMatch(/^[0-9a-f]{32}$/);

  const decipher = createDecipheriv(
    'aes-256-cbc',
    Buffer.from(nonce, 'utf8'),
    Buffer.from(iv as string, 'base64'),
  );
  return Buffer.concat([
    decipher.update(Buffer.from(body as string, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

describe('parseLoginPolicy', () => {
  it('reads the canonical field names', () => {
    expect(parseLoginPolicy({ captchaEnabled: true, mfaEnabled: false })).toEqual({
      captchaEnabled: true,
      mfaEnabled: false,
    });
  });

  it('tolerates alternate field names from unverified panels (TODO verify)', () => {
    expect(parseLoginPolicy({ enableCaptcha: true, enableMFA: true })).toEqual({
      captchaEnabled: true,
      mfaEnabled: true,
    });
  });

  it('reads needCaptcha from a verified v2.5.1 setting payload', () => {
    expect(parseLoginPolicy({ needCaptcha: true, passkeySetting: false })).toEqual({
      captchaEnabled: true,
      mfaEnabled: false,
    });
  });

  it('defaults to disabled when fields are missing or malformed', () => {
    expect(parseLoginPolicy(null)).toEqual({ captchaEnabled: false, mfaEnabled: false });
    expect(parseLoginPolicy({ captchaEnabled: 'yes' })).toEqual({
      captchaEnabled: false,
      mfaEnabled: false,
    });
  });
});

describe('parseCaptchaChallenge', () => {
  it('reads the id and a base64 image into a displayable data URI', () => {
    expect(parseCaptchaChallenge({ captchaID: 'c1', image: 'aGVsbG8=' })).toEqual({
      captchaId: 'c1',
      image: 'data:image/png;base64,aGVsbG8=',
    });
  });

  it('keeps an existing data URI or absolute URL unchanged', () => {
    expect(
      parseCaptchaChallenge({ captchaId: 'c2', imagePath: 'data:image/png;base64,QQ==' }),
    ).toEqual({ captchaId: 'c2', image: 'data:image/png;base64,QQ==' });
    expect(parseCaptchaChallenge({ id: 'c3', img: 'https://panel/c.png' })?.image).toBe(
      'https://panel/c.png',
    );
  });

  it('returns null when the challenge is incomplete', () => {
    expect(parseCaptchaChallenge({ captchaID: 'c1' })).toBeNull();
    expect(parseCaptchaChallenge({ image: 'x' })).toBeNull();
  });
});

describe('parsePanelVersion', () => {
  it('reads systemVersion from /settings/search data', () => {
    expect(parsePanelVersion({ systemVersion: 'v2.5.1' })).toBe('v2.5.1');
  });

  it('ignores missing or empty values', () => {
    expect(parsePanelVersion({})).toBeUndefined();
    expect(parsePanelVersion(null)).toBeUndefined();
    expect(parsePanelVersion({ systemVersion: '  ' })).toBeUndefined();
  });
});

describe('ConnectionAttempt API-Key', () => {
  it('verifies the key, records the version and hostname', async () => {
    const runtime = runtimeWith((request) => {
      if (request.path === '/dashboard/base/os') {
        return envelope({ hostname: 'prod-ecs-01', os: 'Ubuntu' });
      }
      return envelope({ systemVersion: 'v2.5.1' });
    });
    const attempt = new ConnectionAttempt({
      apiKey: 'key',
      authMode: 'api-key',
      endpoint: ENDPOINT,
      runtime,
    });

    const result = await attempt.testConnection();

    expect(result.ok).toBe(true);
    expect(result.panelVersion).toBe('v2.5.1');
    expect(result.hostname).toBe('prod-ecs-01');
    expect(runtime.requests.map((request) => request.method)).toEqual(['GET', 'POST']);
    expect(runtime.requests[0]?.headers['1Panel-Token']).toBeDefined();
  });

  it('does not block the connection when version probing fails', async () => {
    const runtime = runtimeWith((request) => {
      if (request.path === '/dashboard/base/os') {
        return envelope({ hostname: 'prod' });
      }
      return envelope(null, 500, 'settings unavailable');
    });
    const attempt = new ConnectionAttempt({
      apiKey: 'key',
      authMode: 'api-key',
      endpoint: ENDPOINT,
      runtime,
    });

    const result = await attempt.testConnection();

    expect(result.ok).toBe(true);
    expect(result.panelVersion).toBeUndefined();
  });

  it('returns the classified error for an invalid API-Key', async () => {
    const runtime = runtimeWith(() => envelope(null, 401, 'ErrApiConfigKeyInvalid'));
    const attempt = new ConnectionAttempt({
      apiKey: 'bad',
      authMode: 'api-key',
      endpoint: ENDPOINT,
      runtime,
    });

    const result = await attempt.testConnection();

    expect(result.ok).toBe(false);
    expect(result.error?.kind).toBe('auth');
    expect(result.error?.message).toBe('API-Key 无效');
  });
});

describe('ConnectionAttempt password', () => {
  it('logs in, stores the session and verifies the current user', async () => {
    const runtime = runtimeWith((request) => {
      if (request.path === '/core/auth/setting') {
        return envelope({ captchaEnabled: false, mfaEnabled: false });
      }
      if (request.path === '/core/auth/login') {
        return {
          ...envelope({ name: 'admin' }),
          setCookieHeaders: ['session=s1; Path=/', 'pcsrftoken=' + 'csrf-1; Path=/'],
        };
      }
      if (request.path === '/core/auth/current') {
        return envelope({ name: 'admin' });
      }
      return envelope({ systemVersion: 'v2.5.1' });
    });
    const attempt = new ConnectionAttempt({
      authMode: 'password',
      endpoint: ENDPOINT,
      password: 'pw',
      runtime,
      username: 'admin',
    });

    const login = await attempt.login();
    expect(login.status).toBe('ok');
    if (login.status === 'ok') {
      expect(login.result.ok).toBe(true);
      expect(login.result.panelVersion).toBe('v2.5.1');
    }

    const loginRequest = runtime.requests.find((r) => r.path === '/core/auth/login');
    expect(loginRequest?.headers.EntranceCode).toBe('c2VjcmV0');
    expect(bodyOf(loginRequest as Recorded)).toMatchObject({ name: 'admin', password: 'pw' });
    expect(attempt.session?.session).toBe('s1');
    expect(attempt.session?.pcsrftoken).toBe('csrf-1');
    expect(attempt.cookieJar.csrfToken).toBe('csrf-1');
  });

  it('encrypts the password when the panel issued the RSA key cookie', async () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { format: 'pem', type: 'pkcs8' },
      publicKeyEncoding: { format: 'pem', type: 'spki' },
    });
    const keyCookie = encodeURIComponent(Buffer.from(publicKey, 'utf8').toString('base64'));

    const runtime = runtimeWith((request) => {
      if (request.path === '/core/auth/setting') {
        return {
          ...envelope({ needCaptcha: false }),
          setCookieHeaders: [`panel_public_key=${keyCookie}; Path=/`],
        };
      }
      if (request.path === '/core/auth/login') {
        return {
          ...envelope({ name: 'admin' }),
          setCookieHeaders: ['session=s1; Path=/'],
        };
      }
      if (request.path === '/core/auth/current') {
        return envelope({ name: 'admin' });
      }
      return envelope({ systemVersion: 'v2.5.1' });
    });
    const attempt = new ConnectionAttempt({
      authMode: 'password',
      endpoint: ENDPOINT,
      password: 'pw-S3cret',
      randomBytes: deterministicRandom(),
      runtime,
      username: 'admin',
    });

    const login = await attempt.login();
    expect(login.status).toBe('ok');

    const loginRequest = runtime.requests.find((r) => r.path === '/core/auth/login');
    const body = bodyOf(loginRequest as Recorded);
    expect(body).toMatchObject({
      authMethod: 'session',
      authSource: 'local',
      language: 'zh',
      name: 'admin',
    });
    expect(body.password).not.toBe('pw-S3cret');
    expect(decryptPassword(String(body.password), privateKey)).toBe('pw-S3cret');
  });

  it('aborts login without posting when the issued key cookie is malformed', async () => {
    const runtime = runtimeWith((request) => {
      if (request.path === '/core/auth/setting') {
        return {
          ...envelope({ captchaEnabled: false, mfaEnabled: false }),
          setCookieHeaders: ['panel_public_key=not-a-pem; Path=/'],
        };
      }
      return envelope({ name: 'admin' });
    });
    const attempt = new ConnectionAttempt({
      authMode: 'password',
      endpoint: ENDPOINT,
      password: 'pw-S3cret',
      runtime,
      username: 'admin',
    });

    const login = await attempt.login();

    expect(login.status).toBe('error');
    if (login.status === 'error') {
      expect(login.error.kind).toBe('auth');
    }
    expect(runtime.requests.some((r) => r.path === '/core/auth/login')).toBe(false);
  });

  it('returns a captcha challenge before login when the policy enables it', async () => {
    const runtime = runtimeWith((request) => {
      if (request.path === '/core/auth/setting') {
        return envelope({ captchaEnabled: true, mfaEnabled: false });
      }
      if (request.path === '/core/auth/captcha') {
        return envelope({ captchaID: 'c1', image: 'aGVsbG8=' });
      }
      return envelope({ name: 'admin' });
    });
    const attempt = new ConnectionAttempt({
      authMode: 'password',
      endpoint: ENDPOINT,
      password: 'pw',
      runtime,
      username: 'admin',
    });

    const first = await attempt.login();
    expect(first.status).toBe('captcha');
    if (first.status === 'captcha') {
      expect(first.challenge.captchaId).toBe('c1');
    }

    const second = await attempt.login({ captchaCode: '1234' });
    expect(second.status).toBe('ok');
    const loginRequest = runtime.requests.find((r) => r.path === '/core/auth/login');
    expect(bodyOf(loginRequest as Recorded)).toMatchObject({
      captcha: '1234',
      captchaID: 'c1',
    });
  });

  it('asks for MFA after a successful password login, then verifies the code', async () => {
    const runtime = runtimeWith((request) => {
      if (request.path === '/core/auth/setting') {
        return envelope({ captchaEnabled: false, mfaEnabled: true });
      }
      if (request.path === '/core/auth/login') {
        return {
          ...envelope({ name: 'admin' }),
          setCookieHeaders: ['session=s1; Path=/'],
        };
      }
      if (request.path === '/core/auth/mfalogin') {
        return {
          ...envelope({ ok: true }),
          setCookieHeaders: ['pcsrftoken=' + 'csrf-2; Path=/'],
        };
      }
      if (request.path === '/core/auth/current') {
        return envelope({ name: 'admin' });
      }
      return envelope({ systemVersion: 'v2.5.1' });
    });
    const attempt = new ConnectionAttempt({
      authMode: 'password',
      endpoint: ENDPOINT,
      password: 'pw',
      runtime,
      username: 'admin',
    });

    const first = await attempt.login();
    expect(first.status).toBe('mfa');

    const second = await attempt.submitMfa('123456');
    expect(second.status).toBe('ok');
    const mfaRequest = runtime.requests.find((r) => r.path === '/core/auth/mfalogin');
    expect(bodyOf(mfaRequest as Recorded)).toMatchObject({ code: '123456' });
    expect(mfaRequest?.headers.EntranceCode).toBe('c2VjcmV0');
  });

  it('detects MFA from mfaStatus and sends the mfa session id', async () => {
    const runtime = runtimeWith((request) => {
      if (request.path === '/core/auth/setting') {
        return envelope({ needCaptcha: false });
      }
      if (request.path === '/core/auth/login') {
        return envelope({ mfaSession: 'ms-1', mfaStatus: 'Enable', name: 'admin' });
      }
      if (request.path === '/core/auth/mfalogin') {
        return {
          ...envelope({ name: 'admin' }),
          setCookieHeaders: ['psession=s2; Path=/', 'pcsrftoken=' + 'csrf-2; Path=/'],
        };
      }
      if (request.path === '/core/auth/current') {
        return envelope({ name: 'admin' });
      }
      return envelope({ systemVersion: 'v2.5.1' });
    });
    const attempt = new ConnectionAttempt({
      authMode: 'password',
      endpoint: ENDPOINT,
      password: 'pw',
      runtime,
      username: 'admin',
    });

    const first = await attempt.login();
    expect(first.status).toBe('mfa');

    const second = await attempt.submitMfa('123456');
    expect(second.status).toBe('ok');

    const mfaRequest = runtime.requests.find((r) => r.path === '/core/auth/mfalogin');
    expect(bodyOf(mfaRequest as Recorded)).toEqual({
      authMethod: 'session',
      code: '123456',
      sessionId: 'ms-1',
    });
    expect(attempt.session?.psession).toBe('s2');
  });

  it('returns a classified error for invalid credentials', async () => {
    const runtime = runtimeWith((request) => {
      if (request.path === '/core/auth/setting') {
        return envelope({ captchaEnabled: false, mfaEnabled: false });
      }
      return envelope(null, 401, '用户名或密码错误');
    });
    const attempt = new ConnectionAttempt({
      authMode: 'password',
      endpoint: ENDPOINT,
      password: 'bad',
      runtime,
      username: 'admin',
    });

    const login = await attempt.login();
    expect(login.status).toBe('error');
    if (login.status === 'error') {
      expect(login.error.kind).toBe('auth');
      expect(login.error.message).toContain('用户名或密码错误');
    }
  });

  it('uses credential copy for ErrAuth instead of session-expired copy', async () => {
    const runtime = runtimeWith((request) => {
      if (request.path === '/core/auth/setting') {
        return envelope({ needCaptcha: false });
      }
      return envelope(null, 401, 'ErrAuth');
    });
    const attempt = new ConnectionAttempt({
      authMode: 'password',
      endpoint: ENDPOINT,
      password: 'bad',
      runtime,
      username: 'admin',
    });

    const login = await attempt.login();
    expect(login.status).toBe('error');
    if (login.status === 'error') {
      expect(login.error.kind).toBe('auth');
      expect(login.error.message).toContain('鉴权失败');
      expect(login.error.message).not.toContain('会话已过期');
      expect(login.error.panelCode).toBeUndefined();
    }
  });

  it('restores a persisted cookie jar across attempts', async () => {
    const jar = CookieJar.fromSnapshot({ pcsrftoken: 'csrf-1', session: 's1' });
    const runtime = runtimeWith((request) => {
      if (request.path === '/core/auth/current') {
        return envelope({ name: 'admin' });
      }
      return envelope({ systemVersion: 'v2.5.1' });
    });
    const attempt = new ConnectionAttempt({
      authMode: 'password',
      endpoint: ENDPOINT,
      runtime,
      sessionSnapshot: jar.snapshot(),
    });

    const result = await attempt.testSession();
    expect(result.ok).toBe(true);
    expect(runtime.requests[0]?.headers.Cookie).toBe('pcsrftoken=csrf-1; session=s1');
  });
});
