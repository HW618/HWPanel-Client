import { filterServers } from '../filterServers';
import type { ServerRecord } from '@/core/servers/types';

const records: ServerRecord[] = [
  {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: 'https://prod.example.com',
    id: '1',
    isDefault: true,
    name: 'Prod Main',
  },
  {
    allowSelfSigned: false,
    authMode: 'password',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: 'https://10.0.0.2:8443',
    id: '2',
    isDefault: false,
    name: 'Lab',
  },
];

describe('filterServers', () => {
  it('returns everything for an empty query', () => {
    expect(filterServers(records, '   ')).toEqual(records);
  });

  it('matches the name case-insensitively', () => {
    expect(filterServers(records, 'lab').map((record) => record.id)).toEqual(['2']);
  });

  it('matches the endpoint', () => {
    expect(filterServers(records, '10.0.0.2').map((record) => record.id)).toEqual(['2']);
    expect(filterServers(records, 'PROD.EXAMPLE').map((record) => record.id)).toEqual(['1']);
  });

  it('returns an empty list when nothing matches', () => {
    expect(filterServers(records, 'missing')).toEqual([]);
  });
});
