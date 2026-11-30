import { resolveEntry } from '../resolveEntry';
import type { ServerRecord } from '../types';

function server(id: string, isDefault = false): ServerRecord {
  return {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: `https://${id}.example.com`,
    id,
    isDefault,
    name: id,
  };
}

describe('resolveEntry', () => {
  it('AC-01.1: an empty registry opens the servers overview empty state', () => {
    expect(resolveEntry([])).toEqual({ kind: 'servers-empty' });
  });

  it('AC-01.2: servers without a default open the servers overview list', () => {
    expect(resolveEntry([server('a'), server('b')])).toEqual({ kind: 'servers-list' });
  });

  it('AC-01.3: a default server opens its dashboard directly', () => {
    expect(resolveEntry([server('a'), server('b', true)])).toEqual({
      kind: 'dashboard',
      serverId: 'b',
    });
  });

  it('keeps the default even when other records are offline', () => {
    expect(resolveEntry([server('a', true), server('b')])).toEqual({
      kind: 'dashboard',
      serverId: 'a',
    });
  });
});
