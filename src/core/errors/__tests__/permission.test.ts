// i18n-allow-cjk-file -- fixtures exercise classification and bubble copy.
import { ACCESS_COPY, accessKindOf } from '../permission';

describe('accessKindOf', () => {
  it('classifies an explicit 403 as permission, not an expired session', () => {
    expect(accessKindOf({ status: 403 })).toBe('permission');
    expect(accessKindOf({ code: 403 })).toBe('permission');
  });

  it('classifies permission messages', () => {
    expect(accessKindOf({ message: '权限不足' })).toBe('permission');
    expect(accessKindOf({ message: 'forbidden' })).toBe('permission');
  });

  it('classifies unsupported-version messages', () => {
    expect(accessKindOf({ message: 'unsupported endpoint' })).toBe('unsupported');
    expect(accessKindOf({ message: '当前面板版本不支持' })).toBe('unsupported');
  });

  it('leaves unrelated failures to the existing mapping', () => {
    expect(accessKindOf({ code: 500, message: 'internal error' })).toBeNull();
    expect(accessKindOf({ message: '用户未登录' })).toBeNull();
  });

  it('does not treat a bare version or filesystem denial as panel access errors', () => {
    expect(accessKindOf({ code: 500, message: 'openresty version 1.21 reload failed' })).toBeNull();
    expect(accessKindOf({ code: 500, message: 'permission denied: /var/log/nginx' })).toBeNull();
  });
});

describe('ACCESS_COPY', () => {
  it('points at the dedicated i18n titles and messages', () => {
    expect(ACCESS_COPY.permission.titleKey).toBe('errors.permission.title');
    expect(ACCESS_COPY.unsupported.messageKey).toBe('errors.unsupported.message');
  });
});
