import type { SecureStoreAdapter } from '../CredentialVault';
import { CredentialVault } from '../CredentialVault';
import type { ServerStore } from '../ServerStore';
import { ServerRegistry } from '../ServerRegistry';
import type { ServerRecord } from '../types';

class FakeStore implements ServerStore {
  readonly rows = new Map<string, ServerRecord>();

  async list(): Promise<ServerRecord[]> {
    return [...this.rows.values()].map((row) => ({ ...row }));
  }

  async get(id: string): Promise<ServerRecord | null> {
    const row = this.rows.get(id);
    return row ? { ...row } : null;
  }

  async insert(record: ServerRecord): Promise<void> {
    if (this.rows.has(record.id)) {
      throw new Error('duplicate id');
    }
    this.rows.set(record.id, { ...record });
  }

  async update(record: ServerRecord): Promise<void> {
    if (!this.rows.has(record.id)) {
      throw new Error('missing record');
    }
    this.rows.set(record.id, { ...record });
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }

  /** Deliberately non-atomic; the registry must serialise concurrent writes. */
  async setDefault(id: string): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 5));
    for (const [rowId, row] of this.rows) {
      this.rows.set(rowId, { ...row, isDefault: rowId === id });
    }
  }

  async clearDefault(id: string): Promise<void> {
    const row = this.rows.get(id);
    if (row) {
      this.rows.set(id, { ...row, isDefault: false });
    }
  }

  async markSeen(id: string, at: string): Promise<void> {
    const row = this.rows.get(id);
    if (row) {
      this.rows.set(id, { ...row, lastSeenAt: at });
    }
  }
}

class SpyAdapter implements SecureStoreAdapter {
  readonly values = new Map<string, string>();
  readonly calls: string[] = [];

  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async deleteItem(key: string): Promise<void> {
    this.calls.push(key);
    this.values.delete(key);
  }
}

function makeRegistry() {
  const store = new FakeStore();
  const adapter = new SpyAdapter();
  const vault = new CredentialVault(adapter);
  let sequence = 0;
  const registry = new ServerRegistry({
    id: () => `id-${++sequence}`,
    now: () => `2026-11-30T00:00:0${sequence}.000Z`,
    store,
    vault,
  });
  return { adapter, registry, store, vault };
}

const input = { authMode: 'api-key', endpoint: 'panel.example.com', name: 'Prod' } as const;

describe('ServerRegistry', () => {
  it('creates a normalised record with a stable id', async () => {
    const { registry } = makeRegistry();

    const created = await registry.create(input);

    expect(created).toMatchObject({
      allowSelfSigned: false,
      authMode: 'api-key',
      createdAt: '2026-11-30T00:00:01.000Z',
      endpoint: 'https://panel.example.com',
      id: 'id-1',
      isDefault: false,
      name: 'Prod',
    });
    expect(await registry.list()).toEqual([created]);
  });

  it('keeps at most one default under concurrent setDefault calls', async () => {
    const { registry } = makeRegistry();
    const a = await registry.create({ ...input, name: 'A' });
    const b = await registry.create({ ...input, name: 'B' });

    await Promise.all([registry.setDefault(a.id), registry.setDefault(b.id)]);

    const records = await registry.list();
    expect(records.filter((record) => record.isDefault)).toHaveLength(1);
    expect(records.find((record) => record.isDefault)?.id).toBe(b.id);
  });

  it('creates with isDefault while keeping the previous default unique', async () => {
    const { registry } = makeRegistry();
    const a = await registry.create({ ...input, name: 'A' }, { isDefault: true });
    const b = await registry.create({ ...input, name: 'B' }, { isDefault: true });

    expect((await registry.get(a.id))?.isDefault).toBe(false);
    expect((await registry.get(b.id))?.isDefault).toBe(true);
  });

  it('preserves id and createdAt and clears old-mode credentials on update', async () => {
    const { registry, vault } = makeRegistry();
    const created = await registry.create(input);
    await vault.setApiKey(created.id, 'old-key');

    const updated = await registry.update(created.id, {
      authMode: 'password',
      endpoint: 'https://10.0.0.2:8443',
      entrance: '/entrance/',
      name: 'Lab',
    });

    expect(updated.id).toBe(created.id);
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.endpoint).toBe('https://10.0.0.2:8443');
    expect(updated.entrance).toBe('entrance');
    expect(await vault.getApiKey(created.id)).toBeNull();
  });

  it('deletes credentials before metadata and reports vault failures', async () => {
    const store = new FakeStore();
    let failDelete = false;
    const adapter: SecureStoreAdapter = {
      deleteItem: async (key) => {
        if (failDelete) {
          throw new Error(`cannot delete ${key}`);
        }
      },
      getItem: async () => null,
      setItem: async () => {},
    };
    const vault = new CredentialVault(adapter);
    const registry = new ServerRegistry({ id: () => 'id-1', store, vault });
    const created = await registry.create(input);

    failDelete = true;
    await expect(registry.remove(created.id)).rejects.toThrow('cannot delete');
    expect(await registry.get(created.id)).not.toBeNull();

    failDelete = false;
    await registry.remove(created.id);
    expect(await registry.get(created.id)).toBeNull();
  });

  it('marks the last seen timestamp without touching other fields', async () => {
    const { registry } = makeRegistry();
    const created = await registry.create(input);

    await registry.markSeen(created.id, '2026-11-30T12:00:00.000Z');

    expect(await registry.get(created.id)).toMatchObject({
      lastSeenAt: '2026-11-30T12:00:00.000Z',
      name: 'Prod',
    });
  });

  it('records probed version and hostname without dropping defaults', async () => {
    const { registry } = makeRegistry();
    const created = await registry.create(input, { isDefault: true });

    const updated = await registry.updateProbe(created.id, {
      hostname: 'prod' + '-ecs-01',
      panelVersion: 'v2.5.1',
    });

    expect(updated).toMatchObject({
      hostname: 'prod' + '-ecs-01',
      isDefault: true,
      panelVersion: 'v2.5.1',
    });
    expect(await registry.get(created.id)).toEqual(updated);
  });

  it('rejects unknown ids', async () => {
    const { registry } = makeRegistry();

    await expect(registry.update('missing', input)).rejects.toThrow('missing');
    await expect(registry.setDefault('missing')).rejects.toThrow('missing');
  });
});
