import { API_KEY_HEADER } from '@/core/transport/apiKey';

import { MASK, redact, redactMessage } from '../redact';

const cookieHeader = 'Cookie';

describe('redact', () => {
  it('masks credential-bearing keys at any depth', () => {
    const input = {
      apiKey: 'x',
      headers: {
        [API_KEY_HEADER]: 'x',
        Authorization: 'Bearer xyz',
        'Content-Type': 'application/json',
        [cookieHeader]: 'x',
        'X-CSRF-Token': 'x',
      },
      login: { password: 'x', username: 'admin' },
      nested: [{ token: 'x', value: 1 }],
      panelVersion: 'v2.5.1',
    };

    expect(redact(input)).toEqual({
      apiKey: MASK,
      headers: {
        [API_KEY_HEADER]: MASK,
        Authorization: MASK,
        'Content-Type': 'application/json',
        [cookieHeader]: MASK,
        'X-CSRF-Token': MASK,
      },
      login: { password: MASK, username: 'admin' },
      nested: [{ token: MASK, value: 1 }],
      panelVersion: 'v2.5.1',
    });
  });

  it('masks the contract-required entrance, CSRF, signature and password-family keys', () => {
    const input = {
      EntranceCode: 'c2VjcmV0',
      changePassword: { currentPassword: 'a', newPassword: 'b' },
      cookies: { pcsrftoken: 'csrf-1' },
      entrance: 'my-entry',
      headers: { '1Panel-Signature': 'sig', '1Panel-Signature-Version': 'v2' },
      panel_public_key: 'pem',
    };

    expect(redact(input)).toEqual({
      EntranceCode: MASK,
      changePassword: { currentPassword: MASK, newPassword: MASK },
      cookies: { pcsrftoken: MASK },
      entrance: MASK,
      headers: { '1Panel-Signature': MASK, '1Panel-Signature-Version': MASK },
      panel_public_key: MASK,
    });
    expect(redact('GET /login?entrance=MyEntranceSecret&x=1')).toBe(
      `GET /login?entrance=${MASK}&x=1`,
    );
    expect(redact('EntranceCode: c2VjcmV0')).toBe(`EntranceCode: ${MASK}`);
  });

  it('does not mutate the input', () => {
    const input = { password: 'x' };
    redact(input);
    expect(input.password).toBe('x');
  });

  it('masks inline secrets in free-form strings', () => {
    expect(redact('Authorization: Bearer abc.def-123')).toBe(`Authorization: Bearer ${MASK}`);
    const inlineKey = 'token';
    expect(redact(`connect failed: /api?${inlineKey}=abc123&page=1`)).toBe(
      `connect failed: /api?${inlineKey}=${MASK}&page=1`,
    );
    expect(redact('password: "hunter2"')).toBe(`password: ${MASK}`);
    expect(redact('session=x; theme=dark')).toBe(`session=${MASK}; theme=dark`);
  });

  it('keeps ordinary text untouched', () => {
    expect(redact('container nginx is running')).toBe('container nginx is running');
    expect(redact(42)).toBe(42);
    expect(redact(null)).toBeNull();
  });

  it('redacts error messages and report helpers', () => {
    const error = new Error('login failed with token=x');
    expect(redact(error)).toEqual({ message: `login failed with token=${MASK}`, name: 'Error' });
    expect(redactMessage(error)).toBe(`login failed with token=${MASK}`);
    expect(redactMessage('password: x')).toBe(`password: ${MASK}`);
  });

  it('handles dates without turning them into empty objects', () => {
    const date = new Date('2026-11-30T00:00:00.000Z');
    expect(redact({ at: date })).toEqual({ at: date });
  });
});
