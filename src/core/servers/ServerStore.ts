import type { ServerRecord } from './types';

/** Storage port used by `ServerRegistry`; the production implementation is SQLite. */
export interface ServerStore {
  list(): Promise<ServerRecord[]>;
  get(id: string): Promise<ServerRecord | null>;
  insert(record: ServerRecord): Promise<void>;
  update(record: ServerRecord): Promise<void>;
  delete(id: string): Promise<void>;
  /** Transactionally clears every other default and marks `id`. */
  setDefault(id: string): Promise<void>;
  clearDefault(id: string): Promise<void>;
  markSeen(id: string, at: string): Promise<void>;
}
