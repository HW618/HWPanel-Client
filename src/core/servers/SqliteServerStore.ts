import type { SQLiteDatabase } from 'expo-sqlite';

import type { ServerStore } from './ServerStore';
import type { ServerRecord } from './types';

interface ServerRow {
  id: string;
  name: string;
  endpoint: string;
  entrance: string | null;
  allow_self_signed: number;
  auth_mode: ServerRecord['authMode'];
  is_default: number;
  created_at: string;
  last_seen_at: string | null;
  last_error: string | null;
  panel_version: string | null;
  hostname: string | null;
}

const SELECT = `
  SELECT id, name, endpoint, entrance, allow_self_signed, auth_mode, is_default,
         created_at, last_seen_at, last_error, panel_version, hostname
  FROM servers
`;

function parseLastError(value: string | null): ServerRecord['lastError'] {
  if (!value) {
    return undefined;
  }
  try {
    return JSON.parse(value) as NonNullable<ServerRecord['lastError']>;
  } catch {
    return undefined;
  }
}

function toRecord(row: ServerRow): ServerRecord {
  return {
    allowSelfSigned: row.allow_self_signed === 1,
    authMode: row.auth_mode,
    createdAt: row.created_at,
    endpoint: row.endpoint,
    entrance: row.entrance ?? undefined,
    hostname: row.hostname ?? undefined,
    id: row.id,
    isDefault: row.is_default === 1,
    lastError: parseLastError(row.last_error),
    lastSeenAt: row.last_seen_at ?? undefined,
    name: row.name,
    panelVersion: row.panel_version ?? undefined,
  };
}

function optional(value: string | undefined): string | null {
  return value ?? null;
}

export class SqliteServerStore implements ServerStore {
  constructor(private readonly db: SQLiteDatabase) {}

  async list(): Promise<ServerRecord[]> {
    const rows = await this.db.getAllAsync<ServerRow>(`${SELECT} ORDER BY created_at ASC, id ASC`);
    return rows.map(toRecord);
  }

  async get(id: string): Promise<ServerRecord | null> {
    const row = await this.db.getFirstAsync<ServerRow>(`${SELECT} WHERE id = ?`, id);
    return row ? toRecord(row) : null;
  }

  async insert(record: ServerRecord): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO servers (
         id, name, endpoint, entrance, allow_self_signed, auth_mode, is_default,
         created_at, last_seen_at, last_error, panel_version, hostname
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      record.id,
      record.name,
      record.endpoint,
      optional(record.entrance),
      record.allowSelfSigned ? 1 : 0,
      record.authMode,
      record.isDefault ? 1 : 0,
      record.createdAt,
      optional(record.lastSeenAt),
      record.lastError ? JSON.stringify(record.lastError) : null,
      optional(record.panelVersion),
      optional(record.hostname),
    );
  }

  async update(record: ServerRecord): Promise<void> {
    const existing = await this.db.getFirstAsync<{ endpoint: string }>(
      'SELECT endpoint FROM servers WHERE id = ?',
      record.id,
    );
    if (existing != null && existing.endpoint !== record.endpoint) {
      // Snapshots belong to the previous panel; never serve them for the new one.
      await this.db.runAsync('DELETE FROM overview_snapshots WHERE server_id = ?', record.id);
    }
    const result = await this.db.runAsync(
      `UPDATE servers SET
         name = ?, endpoint = ?, entrance = ?, allow_self_signed = ?, auth_mode = ?,
         last_seen_at = ?, last_error = ?, panel_version = ?, hostname = ?
       WHERE id = ?`,
      record.name,
      record.endpoint,
      optional(record.entrance),
      record.allowSelfSigned ? 1 : 0,
      record.authMode,
      optional(record.lastSeenAt),
      record.lastError ? JSON.stringify(record.lastError) : null,
      optional(record.panelVersion),
      optional(record.hostname),
      record.id,
    );
    if (result.changes === 0) {
      throw new Error(`Server "${record.id}" not found`);
    }
  }

  async delete(id: string): Promise<void> {
    await this.db.withExclusiveTransactionAsync(async (transaction) => {
      await transaction.runAsync('DELETE FROM overview_snapshots WHERE server_id = ?', id);
      const result = await transaction.runAsync('DELETE FROM servers WHERE id = ?', id);
      if (result.changes === 0) {
        throw new Error(`Server "${id}" not found`);
      }
    });
  }

  async setDefault(id: string): Promise<void> {
    await this.db.withExclusiveTransactionAsync(async (transaction) => {
      await transaction.runAsync('UPDATE servers SET is_default = 0 WHERE is_default = 1');
      const result = await transaction.runAsync(
        'UPDATE servers SET is_default = 1 WHERE id = ?',
        id,
      );
      if (result.changes === 0) {
        throw new Error(`Server "${id}" not found`);
      }
    });
  }

  async clearDefault(id: string): Promise<void> {
    await this.db.runAsync('UPDATE servers SET is_default = 0 WHERE id = ?', id);
  }

  async markSeen(id: string, at: string): Promise<void> {
    await this.db.runAsync('UPDATE servers SET last_seen_at = ? WHERE id = ?', at, id);
  }
}
