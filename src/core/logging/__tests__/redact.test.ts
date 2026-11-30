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
