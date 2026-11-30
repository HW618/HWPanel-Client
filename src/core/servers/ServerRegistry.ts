import type { CredentialVault } from './CredentialVault';
import { normalizeServerInput } from './endpoint';
import { createServerId } from './id';
import type { ServerStore } from './ServerStore';
import type { ServerInput, ServerRecord } from './types';

export interface ServerRegistryDeps {
  store: ServerStore;
  vault: CredentialVault;
  now?: () => string;
  id?: () => string;
}

export interface CreateServerOptions {
  isDefault?: boolean;
}

/**
 * Serialises writes so "set default" cannot interleave, and pairs metadata
 * deletion with credential deletion (contracts/local/server-registry.md §4).
 */
export class ServerRegistry {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: ServerRegistryDeps) {}

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task, task);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private now(): string {
    return this.deps.now?.() ?? new Date().toISOString();
  }

  private async require(id: string): Promise<ServerRecord> {
    const record = await this.deps.store.get(id);
    if (!record) {
      throw new Error(`Server "${id}" not found`);
    }
    return record;
  }

  list(): Promise<ServerRecord[]> {
    return this.enqueue(() => this.deps.store.list());
  }

  get(id: string): Promise<ServerRecord | null> {
    return this.enqueue(() => this.deps.store.get(id));
  }

  create(input: ServerInput, options: CreateServerOptions = {}): Promise<ServerRecord> {
    return this.enqueue(async () => {
      const normalized = normalizeServerInput(input);
      const id = this.deps.id?.() ?? createServerId();
      const record: ServerRecord = {
        ...normalized,
        createdAt: this.now(),
        id,
        isDefault: false,
      };

      await this.deps.store.insert(record);
      if (options.isDefault) {
        await this.deps.store.setDefault(record.id);
        return { ...record, isDefault: true };
      }
      return record;
    });
  }

  update(id: string, input: ServerInput): Promise<ServerRecord> {
    return this.enqueue(async () => {
      const existing = await this.require(id);
      const normalized = normalizeServerInput({
        ...input,
        allowSelfSigned: input.allowSelfSigned ?? existing.allowSelfSigned,
      });

      if (existing.authMode !== normalized.authMode) {
        // Clear stale credentials first: a failed metadata write is safer than
        // keeping credentials from the previous auth mode.
        await this.deps.vault.clearForModeChange(id, normalized.authMode);
      }

      const next: ServerRecord = { ...existing, ...normalized };
      await this.deps.store.update(next);
      return next;
    });
  }

  remove(id: string): Promise<void> {
    return this.enqueue(async () => {
      await this.require(id);
      // Credentials first: never leave an orphaned secret if metadata deletion fails.
      await this.deps.vault.deleteAll(id);
      await this.deps.store.delete(id);
    });
  }

  setDefault(id: string): Promise<void> {
    return this.enqueue(async () => {
      await this.require(id);
      await this.deps.store.setDefault(id);
    });
  }

  clearDefault(id: string): Promise<void> {
    return this.enqueue(async () => {
      await this.require(id);
      await this.deps.store.clearDefault(id);
    });
  }

  markSeen(id: string, at: string = this.now()): Promise<void> {
    return this.enqueue(async () => {
      await this.require(id);
      await this.deps.store.markSeen(id, at);
    });
  }

  /** Best-effort connection metadata; never changes the user's default flag. */
  updateProbe(
    id: string,
    probe: { panelVersion?: string; hostname?: string },
  ): Promise<ServerRecord> {
    return this.enqueue(async () => {
      const existing = await this.require(id);
      const next: ServerRecord = {
        ...existing,
        hostname: probe.hostname ?? existing.hostname,
        panelVersion: probe.panelVersion ?? existing.panelVersion,
      };
      await this.deps.store.update(next);
      return next;
    });
  }
}
