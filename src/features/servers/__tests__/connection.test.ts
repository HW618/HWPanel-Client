import { buildPanelEndpoint, assessPanelVersion } from '../api/connection';

describe('buildPanelEndpoint', () => {
  it('splits a normalised URL into scheme/host/port and carries the entrance', () => {
    expect(
      buildPanelEndpoint({
        allowSelfSigned: true,
        authMode: 'password',
        endpoint: 'https://panel.example.com:8443',
        entrance: '/secret/',
      }),
    ).toEqual({
      allowSelfSigned: true,
      authMode: 'password',
      entrance: 'secret',
      host: 'panel.example.com',
      port: 8443,
      scheme: 'https',
    });
  });

  it('uses the default ports for http and https', () => {
    expect(buildPanelEndpoint({ endpoint: 'https://panel.example.com' }).port).toBe(443);
    expect(buildPanelEndpoint({ endpoint: 'http://10.0.0.2' }).port).toBe(80);
  });

  it('keeps IPv6 hosts parseable by the native trust store', () => {
    const endpoint = buildPanelEndpoint({ endpoint: 'https://[fd00::1]:8443' });
    expect(endpoint.host).toBe('[fd00::1]');
    expect(endpoint.port).toBe(8443);
  });
});

describe('assessPanelVersion', () => {
  it('accepts the verified v2.5 baseline', () => {
    expect(assessPanelVersion('v2.5.1')).toBe('compatible');
    expect(assessPanelVersion('2.5.0')).toBe('compatible');
  });

  it('flags other v2 versions as unverified instead of blocking', () => {
    expect(assessPanelVersion('v2.4.9')).toBe('unverified');
    expect(assessPanelVersion('v2.6.0')).toBe('unverified');
  });

  it('flags v1 and unparseable versions as incompatible', () => {
    expect(assessPanelVersion('v1.10.0')).toBe('incompatible');
    expect(assessPanelVersion('unknown')).toBe('incompatible');
  });

  it('stays silent when probing produced no version', () => {
    expect(assessPanelVersion(undefined)).toBe('unknown');
  });
});
