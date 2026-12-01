// i18n-allow-cjk-file -- assertions exercise the zh-CN error catalogue.
import { createHash } from 'node:crypto';

import { API_KEY_HEADER } from '../apiKey';
import { CookieJar } from '../cookieJar';
import { createPanelTransport } from '../createPanelTransport';
import type { NativeHttpRequest, NativeHttpResponse, TransportRuntime } from '../nativeTransport';
import type { PanelEndpoint } from '../types';

jest.mock('../nativeTransport', () => ({
  nativeTransport: {
    ping: jest.fn(),
    request: jest.fn(),
    setAllowSelfSigned: jest.fn(),
  },
}));

const ENDPOINT: PanelEndpoint = {
  allowSelfSigned: false,
  entrance: '/secret/',
  host: 'panel.example.com',
  port: 8443,
  scheme: 'https',
};

function response(overrides: Partial<NativeHttpResponse> = {}): NativeHttpResponse {
  return {
    body: '{"code":200,"message":"success","data":{"ok":true}}',
    headers: { 'content-type': 'application/json' },
    setCookieHeaders: [],
    status: 200,
    ...overrides,
  };
}

function runtimeWith(
  handler: (request: NativeHttpRequest) => NativeHttpResponse | Promise<NativeHttpResponse>,
): TransportRuntime & { requests: NativeHttpRequest[]; trust: boolean[] } {
  const requests: NativeHttpRequest[] = [];
  const trust: boolean[] = [];
  return {
    requests,
    trust,
    async request(request) {
      requests.push(request);
      return handler(request);
    },
    async setAllowSelfSigned(_host, _port, enabled) {
      trust.push(enabled);
    },
  };
}

describe('createPanelTransport.request', () => {
  it('builds the API base URL and API-Key headers, then parses the envelope', async () => {
    const runtime = runtimeWith(() => response());
    const transport = createPanelTransport(ENDPOINT, {
      apiKey: 'key-123',
      authMode: 'api-key',
      runtime,
    });

    const result = await transport.request<{ ok: boolean }>({
      method: 'POST',
      path: '/settings/search',
    });

    expect(runtime.requests).toHaveLength(1);
    const sent = runtime.requests[0];
    expect(sent?.url).toBe('https://panel.example.com:8443/api/v2/settings/search');
    expect(sent?.method).toBe('POST');
    expect(sent?.headers[API_KEY_HEADER]).toBe(
      createHash('md5').update(`1panelkey-123${sent?.headers['1Panel-Timestamp']}`).digest('hex'),
    );
    expect(sent?.headers.Cookie).toBeUndefined();
    expect(sent?.headers.EntranceCode).toBeUndefined();
    expect(result.ok).toBe(true);
  });

  it('brackets IPv6 hosts when building the request URL', async () => {
    const runtime = runtimeWith(() => response());
    const transport = createPanelTransport(
      { ...ENDPOINT, host: '[fd00::1]', port: 8443 },
      { apiKey: 'key', authMode: 'api-key', runtime },
    );

    await transport.request({ method: 'GET', path: '/core/auth/current' });

    expect(runtime.requests[0]?.url).toBe('https://[fd00::1]:8443/api/v2/core/auth/current');
  });

  it('serialises JSON bodies and sends cookies plus CSRF for session writes', async () => {
    const jar = new CookieJar();
    jar.applySetCookieHeaders(['session=abc; Path=/', 'pcsrftoken=csrf-1; Path=/']);
    const runtime = runtimeWith(() => response());
    const transport = createPanelTransport(ENDPOINT, {
      authMode: 'password',
      cookieJar: jar,
      runtime,
    });

    await transport.request({ method: 'POST', path: '/core/auth/current', body: { a: 1 } });

    const sent = runtime.requests[0];
    expect(sent?.headers.Cookie).toBe('session=abc; pcsrftoken=csrf-1');
    expect(sent?.headers['X-CSRF-Token']).toBe('csrf-1');
    expect(sent?.headers['Content-Type']).toBe('application/json');
    expect(sent?.body).toBe('{"a":1}');
  });

  it('sends EntranceCode only on login-class paths', async () => {
    const jar = new CookieJar();
    const runtime = runtimeWith(() => response());
    const transport = createPanelTransport(ENDPOINT, {
      authMode: 'password',
      cookieJar: jar,
      runtime,
    });

    await transport.request({ method: 'POST', path: '/core/auth/login' });
    await transport.request({ method: 'GET', path: '/core/auth/current' });

    expect(runtime.requests[0]?.headers.EntranceCode).toBe('c2VjcmV0'); // base64('secret')
    expect(runtime.requests[1]?.headers.EntranceCode).toBeUndefined();
  });

  it('stores Set-Cookie headers from any response, including errors', async () => {
    const jar = new CookieJar();
    const runtime = runtimeWith(() =>
      response({
        body: '{"code":401,"message":"bad password","data":null}',
        setCookieHeaders: ['session=new; Path=/', 'pcsrftoken=' + 'csrf-2; Path=/'],
      }),
    );
    const transport = createPanelTransport(ENDPOINT, {
      authMode: 'password',
      cookieJar: jar,
      runtime,
    });

    await transport.request({ method: 'POST', path: '/core/auth/login' });

    expect(jar.get('session')).toBe('new');
    expect(jar.csrfToken).toBe('csrf-2');
  });

  it('applies the trust policy before every request and forwards allowSelfSigned per request', async () => {
    const runtime = runtimeWith(() => response());
    const transport = createPanelTransport(
      { ...ENDPOINT, allowSelfSigned: true },
      {
        authMode: 'api-key',
        apiKey: 'key',
        runtime,
      },
    );

    await transport.request({ method: 'GET', path: '/core/auth/current' });

    expect(runtime.trust).toEqual([true]);
    expect(runtime.requests[0]?.allowSelfSigned).toBe(true);
  });

  it('maps native timeout and TLS failures through the error catalogue', async () => {
    const timeoutRuntime = runtimeWith(() =>
      response({ body: '', errorCode: 'timeout', errorMessage: 'timed out' }),
    );
    const timeout = await createPanelTransport(ENDPOINT, {
      authMode: 'api-key',
      apiKey: 'key',
      runtime: timeoutRuntime,
    }).request({ method: 'GET', path: '/core/auth/current' });

    expect(timeout.ok).toBe(false);
    if (!timeout.ok) {
      expect(timeout.status).toBeNull();
      expect(timeout.error.kind).toBe('timeout');
      expect(timeout.error.message).toContain('连接超时');
    }

    const tlsRuntime = runtimeWith(() =>
      response({ body: '', errorCode: 'tls', errorMessage: 'certificate' }),
    );
    const tls = await createPanelTransport(ENDPOINT, {
      authMode: 'api-key',
      apiKey: 'key',
      runtime: tlsRuntime,
    }).request({ method: 'GET', path: '/core/auth/current' });

    expect(tls.ok).toBe(false);
    if (!tls.ok) {
      expect(tls.error.kind).toBe('tls');
      expect(tls.error.message).toContain('自签名');
    }
  });

  it('classifies API-Key rejection from the envelope', async () => {
    const runtime = runtimeWith(() =>
      response({
        body: '{"code":401,"message":"ErrApiConfigKeyInvalid","data":null}',
      }),
    );
    const result = await createPanelTransport(ENDPOINT, {
      authMode: 'api-key',
      apiKey: 'bad',
      runtime,
    }).request({ method: 'GET', path: '/core/auth/current' });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('auth');
      expect(result.error.panelCode).toBe('ErrApiConfigKeyInvalid');
      expect(result.error.message).toBe('API-Key 无效');
    }
  });

  it('retries a CSRF rejection once, then reports auth', async () => {
    const jar = new CookieJar();
    jar.applySetCookieHeaders(['pcsrftoken=stale; Path=/']);
    const runtime = runtimeWith(() =>
      response({ body: '{"code":401,"message":"CSRF token invalid","data":null}' }),
    );
    const transport = createPanelTransport(ENDPOINT, {
      authMode: 'password',
      cookieJar: jar,
      runtime,
    });

    const result = await transport.request({ method: 'POST', path: '/containers/restart' });

    expect(runtime.requests).toHaveLength(2);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('auth');
    }
  });

  it('maps invalid JSON to a localised unknown error', async () => {
    const runtime = runtimeWith(() => response({ body: '<html>502</html>', status: 502 }));
    const result = await createPanelTransport(ENDPOINT, {
      authMode: 'api-key',
      apiKey: 'key',
      runtime,
    }).request({ method: 'GET', path: '/core/auth/current' });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('unknown');
      expect(result.error.message).toContain('未知错误');
    }
  });
});
