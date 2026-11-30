import { ServerInputError, normalizeEntrance, normalizeServerInput } from '../endpoint';

describe('normalizeEntrance', () => {
  it('trims whitespace and surrounding slashes', () => {
    expect(normalizeEntrance('  /entrance/  ')).toBe('entrance');
    expect(normalizeEntrance('/a/b/')).toBe('a/b');
  });

  it('returns undefined for an empty entrance', () => {
    expect(normalizeEntrance('')).toBeUndefined();
    expect(normalizeEntrance('   /  ')).toBeUndefined();
    expect(normalizeEntrance(undefined)).toBeUndefined();
  });
});

describe('normalizeServerInput', () => {
  it('defaults to https and strips the trailing slash', () => {
    expect(
      normalizeServerInput({ authMode: 'api-key', endpoint: 'panel.example.com', name: 'Prod' }),
    ).toEqual({
      allowSelfSigned: false,
      authMode: 'api-key',
      endpoint: 'https://panel.example.com',
      entrance: undefined,
      name: 'Prod',
    });
  });

  it('keeps an explicit protocol, port and normalised entrance', () => {
    expect(
      normalizeServerInput({
        authMode: 'password',
        endpoint: ' http://10.0.0.2:8080/ ',
        entrance: '/manage/',
        name: '  Lab  ',
      }),
    ).toEqual({
      allowSelfSigned: false,
      authMode: 'password',
      endpoint: 'http://10.0.0.2:8080',
      entrance: 'manage',
      name: 'Lab',
    });
  });

  it('drops the default port', () => {
    expect(
      normalizeServerInput({
        authMode: 'api-key',
        endpoint: 'https://panel.example.com:443',
        name: 'P',
      }).endpoint,
    ).toBe('https://panel.example.com');
  });

  it.each([
    ['', 'endpoint'],
    ['   ', 'endpoint'],
    ['https://panel.example.com/api', 'endpoint'],
    ['https://panel.example.com/?x=1', 'endpoint'],
    ['https://panel.example.com/#x', 'endpoint'],
    ['https://user:pass@panel.example.com', 'endpoint'],
    ['ftp://panel.example.com', 'endpoint'],
  ])('rejects endpoint %p', (endpoint, field) => {
    expect(() => normalizeServerInput({ authMode: 'api-key', endpoint, name: 'P' })).toThrow(
      ServerInputError,
    );
    try {
      normalizeServerInput({ authMode: 'api-key', endpoint, name: 'P' });
    } catch (error) {
      expect((error as ServerInputError).field).toBe(field);
    }
  });

  it('rejects an empty or oversized name', () => {
    expect(() =>
      normalizeServerInput({ authMode: 'api-key', endpoint: 'https://p.example', name: ' ' }),
    ).toThrow(ServerInputError);
    expect(() =>
      normalizeServerInput({
        authMode: 'api-key',
        endpoint: 'https://p.example',
        name: 'x'.repeat(33),
      }),
    ).toThrow(ServerInputError);
  });
});
