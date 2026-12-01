import type { CredentialVault, ServerRecord } from '@/core/servers';

import { createServerSession } from '../session';

jest.mock('@/core/transport/nativeTransport', () => ({
  nativeTransport: {
    getAllowedHosts: jest.fn(),
    ping: jest.fn(),
    request: jest.fn(),
    setAllowSelfSigned: jest.fn(),
  },
}));

function vault(): CredentialVault {
  return {
    getApiKey: jest.fn().mockResolvedValue('key-value'),
    getSession: jest.fn().mockResolvedValue(null),
  } as unknown as CredentialVault;
}

function record(overrides: Partial<ServerRecord> = {}): ServerRecord {
  return {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: 'https://panel.example.com',
    id: 'srv-1',
    isDefault: true,
    name: 'Prod',
    ...overrides,
  };
}

describe('createServerSession', () => {
  it('maps a saved record to the transport endpoint', async () => {
    const session = await createServerSession(
      record({
        allowSelfSigned: true,
        entrance: '/entrance-value/',
        endpoint: 'https://panel.example.com:8443',
      }),
      vault(),
    );

    expect(session.endpoint).toEqual({
      allowSelfSigned: true,
      authMode: 'api-key',
      entrance: 'entrance-value',
      host: 'panel.example.com',
      port: 8443,
      scheme: 'https',
    });
  });

  it('defaults the port from the scheme', async () => {
    const session = await createServerSession(record({ endpoint: 'http://192.168.1.10' }), vault());

    expect(session.endpoint.scheme).toBe('http');
    expect(session.endpoint.port).toBe(80);
  });
});
