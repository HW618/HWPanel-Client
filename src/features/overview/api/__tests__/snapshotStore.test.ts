import type { SnapshotDatabase } from '../snapshotStore';
import { loadStoredSnapshot, saveStoredSnapshot } from '../snapshotStore';
import type { ResourceSnapshot } from '../types';

class FakeDb implements SnapshotDatabase {
  readonly rows = new Map<string, string>();

  async getFirstAsync<T>(source: string, ...params: unknown[]): Promise<T | null> {
    void source;
    const [serverId, net] = params as [string, string];
    const body = this.rows.get(`${serverId}\0${net}`);
    return body == null ? null : ({ body } as T);
  }

  async runAsync(source: string, ...params: unknown[]): Promise<unknown> {
    void source;
    const [serverId, net, body] = params as [string, string, string];
    this.rows.set(`${serverId}\0${net}`, body);
    return { changes: 1 };
  }
}

function snapshot(cpuPercent: number): ResourceSnapshot {
  return {
    cpuDetailedPercent: [1, 2],
    cpuPercent,
    disks: [{ path: '/', percent: 50, total: 100, used: 50 }],
    io: { readBytes: 10, writeBytes: 20 },
    load: { l1: 1, l5: 2, l15: 3 },
    memory: { available: 40, cache: 5, percent: 60, shard: 0, total: 100, used: 60 },
    net: { recv: 100, sent: 200 },
    swap: { percent: 0, total: 0, used: 0 },
    uptimeSeconds: 3600,
  };
}

describe('snapshotStore', () => {
  it('reads back a saved snapshot for the same server and net', async () => {
    const db = new FakeDb();
    const saved = snapshot(42);

    await saveStoredSnapshot('srv-1', 'all', saved, { db });

    await expect(loadStoredSnapshot('srv-1', 'all', { db })).resolves.toEqual(saved);
    await expect(loadStoredSnapshot('srv-1', 'eth0', { db })).resolves.toBeNull();
  });

  it('returns null for an unknown server', async () => {
    const db = new FakeDb();

    await expect(loadStoredSnapshot('missing', 'all', { db })).resolves.toBeNull();
  });

  it('returns null when the stored body is corrupt JSON', async () => {
    const db = new FakeDb();
    db.rows.set('srv-1\0all', '{not json');

    await expect(loadStoredSnapshot('srv-1', 'all', { db })).resolves.toBeNull();
  });

  it('returns null when the stored body has the wrong shape', async () => {
    const db = new FakeDb();
    db.rows.set('srv-1\0all', JSON.stringify({ cpuPercent: 'high' }));

    await expect(loadStoredSnapshot('srv-1', 'all', { db })).resolves.toBeNull();
  });
});
