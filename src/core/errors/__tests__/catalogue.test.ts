// i18n-allow-cjk-file -- assertions exercise the zh-CN error catalogue.
import type { PanelEnvelope } from '@/contracts/envelope';

import {
  classifyAuthMessage,
  classifyPanelCode,
  createPanelError,
  errorFromEnvelope,
  nativeFailure,
} from '../catalogue';

describe('classifyPanelCode', () => {
  it('maps the four API-Key failure keys from the contract', () => {
    expect(classifyPanelCode('ErrApiConfigStatusInvalid')).toBe('auth');
    expect(classifyPanelCode('ErrApiConfigKeyInvalid')).toBe('auth');
    expect(classifyPanelCode('ErrApiConfigKeyTimeInvalid')).toBe('clock-skew');
    expect(classifyPanelCode('ErrApiConfigIPInvalid')).toBe('forbidden-ip');
  });

  it('finds the key inside an upstream message', () => {
    expect(classifyPanelCode('request failed: ErrApiConfigIPInvalid')).toBe('forbidden-ip');
  });

  it('returns null when the message has no known key', () => {
    expect(classifyPanelCode('something else')).toBeNull();
  });
});

describe('classifyAuthMessage', () => {
  it('recognises entrance, captcha, MFA and clock-skew hints', () => {
    expect(classifyAuthMessage('安全入口不正确')).toBe('entrance');
    expect(classifyAuthMessage('请输入图片验证码')).toBe('captcha');
    expect(classifyAuthMessage('请输入 MFA 动态码')).toBe('mfa');
    expect(classifyAuthMessage('timestamp expired')).toBe('clock-skew');
    expect(classifyAuthMessage('IP is not allowed')).toBe('forbidden-ip');
  });

  it('recognises the v2.5.1 English messages', () => {
    expect(classifyAuthMessage('Security entrance information error, check and try again!')).toBe(
      'entrance',
    );
    expect(classifyAuthMessage('API access disabled')).toBe('auth');
    expect(classifyAuthMessage('Invalid API key')).toBe('auth');
    expect(classifyAuthMessage('Invalid API timestamp')).toBe('clock-skew');
    expect(classifyAuthMessage('The API request IP is not on the whitelist')).toBe('forbidden-ip');
  });

  it('defaults to auth', () => {
    expect(classifyAuthMessage('login failed')).toBe('auth');
  });
});

describe('createPanelError', () => {
  it('uses localised copy and appends the upstream message', () => {
    const error = createPanelError({
      kind: 'business',
      status: 502,
      upstreamMessage: 'bad gateway',
    });

    expect(error.kind).toBe('business');
    expect(error.status).toBe(502);
    expect(error.message).toContain('面板服务异常');
    expect(error.message).toContain('bad gateway');
    expect(error.retryable).toBe(true);
  });

  it('does not leak the raw upstream error key into user copy', () => {
    const error = createPanelError({
      kind: 'auth',
      panelCode: 'ErrApiConfigKeyInvalid',
      upstreamMessage: 'ErrApiConfigKeyInvalid',
    });

    expect(error.panelCode).toBe('ErrApiConfigKeyInvalid');
    expect(error.message).toBe('API-Key 无效');
  });

  it('marks credential errors as not retryable', () => {
    expect(createPanelError({ kind: 'auth' }).retryable).toBe(false);
    expect(createPanelError({ kind: 'entrance' }).retryable).toBe(false);
    expect(createPanelError({ kind: 'forbidden-ip' }).retryable).toBe(false);
  });
});

describe('errorFromEnvelope', () => {
  it('classifies API-Key failures from the envelope message', () => {
    const envelope: PanelEnvelope<unknown> = {
      code: 401,
      data: null,
      message: 'ErrApiConfigIPInvalid',
    };

    const error = errorFromEnvelope(envelope, 401);
    expect(error.kind).toBe('forbidden-ip');
    expect(error.status).toBe(401);
    expect(error.message).toBe('当前设备 IP 不在面板白名单');
  });

  it('classifies 401 as auth and 403 as permission', () => {
    const expired = errorFromEnvelope({ code: 401, data: null, message: 'unauthorized' }, 401);
    expect(expired.kind).toBe('auth');
    expect(expired.message).toContain('登录会话已过期');
    expect(expired.message).toContain('unauthorized');

    const denied = errorFromEnvelope({ code: 403, data: null, message: 'forbidden' }, 200);
    expect(denied.kind).toBe('permission');
    expect(denied.message).toContain('当前凭据缺少该操作所需权限');
    expect(denied.retryable).toBe(false);
  });

  it('classifies unsupported endpoints separately from permission', () => {
    const error = errorFromEnvelope(
      { code: 400, data: null, message: 'endpoint not supported on this version' },
      200,
    );
    expect(error.kind).toBe('unsupported');
    expect(error.message).toContain('请升级面板');
  });

  it('keeps an IP-denied 401 as forbidden-ip, not permission', () => {
    const error = errorFromEnvelope({ code: 401, data: null, message: 'IP access denied' }, 200);
    expect(error.kind).toBe('forbidden-ip');
  });

  it('keeps ordinary 500 errors out of permission/unsupported', () => {
    const version = errorFromEnvelope(
      { code: 500, data: null, message: 'openresty version 1.21 reload failed' },
      200,
    );
    expect(version.kind).toBe('business');
    expect(version.retryable).toBe(true);

    const file = errorFromEnvelope(
      { code: 500, data: null, message: 'permission denied: /var/log/nginx' },
      200,
    );
    expect(file.kind).toBe('business');
  });

  it('maps the real v2.5.1 API-Key messages to their specific copy', () => {
    const disabled = errorFromEnvelope(
      { code: 401, data: null, message: 'API access disabled' },
      200,
    );
    expect(disabled.kind).toBe('auth');
    expect(disabled.message).toContain('面板未启用 API 接口');

    const invalid = errorFromEnvelope({ code: 401, data: null, message: 'Invalid API key' }, 200);
    expect(invalid.kind).toBe('auth');
    expect(invalid.message).toContain('API-Key 无效');

    const stale = errorFromEnvelope(
      { code: 401, data: null, message: 'Invalid API timestamp' },
      200,
    );
    expect(stale.kind).toBe('clock-skew');

    const ip = errorFromEnvelope(
      { code: 401, data: null, message: 'The API request IP is not on the whitelist' },
      200,
    );
    expect(ip.kind).toBe('forbidden-ip');
    expect(ip.message).toContain('当前设备 IP 不在面板白名单');
  });

  it('uses credential copy for ErrAuth', () => {
    const error = errorFromEnvelope({ code: 401, data: null, message: 'ErrAuth' }, 200);
    expect(error.kind).toBe('auth');
    expect(error.message).toBe('鉴权失败，请检查凭据后重试');
  });

  it('classifies 5xx as business and keeps it retryable', () => {
    const error = errorFromEnvelope({ code: 500, data: null, message: 'boom' }, 200);
    expect(error.kind).toBe('business');
    expect(error.retryable).toBe(true);
  });

  it('does not treat business-code 400 as auth', () => {
    const error = errorFromEnvelope({ code: 400, data: null, message: 'bad param' }, 200);
    expect(error.kind).toBe('business');
  });
});

describe('nativeFailure', () => {
  it('uses the native kind and keeps network errors retryable', () => {
    expect(nativeFailure('timeout').kind).toBe('timeout');
    expect(nativeFailure('timeout').retryable).toBe(true);
    expect(nativeFailure('tls').kind).toBe('tls');
    expect(nativeFailure('tls').message).toContain('自签名');
  });

  it('falls back to network for unknown native codes', () => {
    expect(nativeFailure('weird').kind).toBe('network');
  });
});
