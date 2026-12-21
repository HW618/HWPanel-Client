import { getServerDatabase } from '@/core/servers/database';

import type { ResourceSnapshot } from './types';

/** Minimal SQLite surface used by the snapshot store; easy to fake in tests. */
export interface SnapshotDatabase {
  getFirstAsync<T>(source: string, ...params: unknown[]): Promise<T | null>;
  runAsync(source: string, ...params: unknown[]): Promise<unknown>;
}

export interface SnapshotStoreOptions {
  /** Test seam; production goes through the shared server database. */
  db?: SnapshotDatabase;
}

interface SnapshotRow {
  body: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function hasNumbers(source: Record<string, unknown>, keys: readonly string[]): boolean {
  return keys.every((key) => isFiniteNumber(source[key]));
}

function isResourceSnapshot(value: unknown): value is ResourceSnapshot {
  if (!isRecord(value)) {
    return false;
  }
  const load = value.load;
  const memory = value.memory;
  const swap = value.swap;
  const io = value.io;
  const net = value.net;
  const disks = value.disks;
  return (
    isFiniteNumber(value.cpuPercent) &&
    isFiniteNumber(value.uptimeSeconds) &&
    isRecord(load) &&
    hasNumbers(load, ['l1', 'l5', 'l15']) &&
    isRecord(memory) &&
    hasNumbers(memory, ['total', 'used', 'percent', 'available', 'cache', 'shard']) &&
    isRecord(swap) &&
    hasNumbers(swap, ['total', 'used', 'percent']) &&
    isRecord(io) &&
    hasNumbers(io, ['readBytes', 'writeBytes']) &&
    isRecord(net) &&
    hasNumbers(net, ['sent', 'recv']) &&
    Array.isArray(value.cpuDetailedPercent) &&
    value.cpuDetailedPercent.every(isFiniteNumber) &&
    Array.isArray(disks) &&
    disks.every(
      (disk) =>
        isRecord(disk) &&
        typeof disk.path === 'string' &&
        hasNumbers(disk, ['total', 'used', 'percent']),
    )
  );
}

async function resolveDb(options?: SnapshotStoreOptions): Promise<SnapshotDatabase> {
  return options?.db ?? getServerDatabase();
}

/** Returns the last saved snapshot for one server/interface, or null on a miss or corrupt body. */
export async function loadStoredSnapshot(
  serverId: string,
  net: string,
  options?: SnapshotStoreOptions,
): Promise<ResourceSnapshot | null> {
  try {
    const db = await resolveDb(options);
    const row = await db.getFirstAsync<SnapshotRow>(
      'SELECT body FROM overview_snapshots WHERE server_id = ? AND net = ?',
      serverId,
      net,
    );
    if (row == null || typeof row.body !== 'string') {
      return null;
    }
    const parsed: unknown = JSON.parse(row.body);
    return isResourceSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Persists one parsed snapshot so the next launch can show it while refreshing. */
export async function saveStoredSnapshot(
  serverId: string,
  net: string,
  snapshot: ResourceSnapshot,
  options?: SnapshotStoreOptions,
): Promise<void> {
  const db = await resolveDb(options);
  await db.runAsync(
    `INSERT INTO overview_snapshots (server_id, net, body, saved_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(server_id, net) DO UPDATE SET
       body = excluded.body,
       saved_at = excluded.saved_at`,
    serverId,
    net,
    JSON.stringify(snapshot),
    new Date().toISOString(),
  );
}
