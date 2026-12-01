import type { DiskRow, HostSummary, ProcessRow, ResourceSnapshot } from './types';

/**
 * v2.5.1 response adapters for `/dashboard/**`. Field names were verified
 * against a real panel (contracts/api/monitor.md §2); unknown shapes degrade
 * to empty/zero values instead of leaking NaN into the UI.
 */

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function num(source: Record<string, unknown>, key: string): number {
  const value = source[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function text(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

export function parseHostSummary(data: unknown): HostSummary | null {
  const source = record(data);
  const hostname = source == null ? undefined : text(source, 'hostname');
  if (source == null || hostname == null) {
    return null;
  }

  const platform = text(source, 'platform');
  const platformVersion = text(source, 'platformVersion');
  const fallbackOs = [platform, platformVersion].filter(Boolean).join(' ');
  const cpuCores = num(source, 'cpuCores');
  const logical = num(source, 'cpuLogicalCores');

  return {
    hostname,
    os: text(source, 'prettyDistro') ?? fallbackOs,
    ipAddress: text(source, 'ipV4Addr'),
    cpuCores,
    cpuLogicalCores: logical > 0 ? logical : cpuCores,
    cpuModelName: text(source, 'cpuModelName'),
  };
}

export function parseResourceSnapshot(data: unknown): ResourceSnapshot | null {
  const source = record(data);
  if (source == null) {
    return null;
  }

  return {
    cpuPercent: num(source, 'cpuPercent'),
    load: {
      l1: num(source, 'load1'),
      l5: num(source, 'load5'),
      l15: num(source, 'load15'),
    },
    memory: {
      total: num(source, 'memoryTotal'),
      used: num(source, 'memoryUsed'),
      percent: num(source, 'memoryUsedPercent'),
      available: num(source, 'memoryAvailable'),
      cache: num(source, 'memoryCache'),
      shard: num(source, 'memoryShard'),
    },
    cpuDetailedPercent: numbers(source.cpuDetailedPercent),
    swap: {
      total: num(source, 'swapMemoryTotal'),
      used: num(source, 'swapMemoryUsed'),
      percent: num(source, 'swapMemoryUsedPercent'),
    },
    disks: parseDisks(source.diskData),
    io: {
      readBytes: num(source, 'ioReadBytes'),
      writeBytes: num(source, 'ioWriteBytes'),
    },
    net: {
      sent: num(source, 'netBytesSent'),
      recv: num(source, 'netBytesRecv'),
    },
    uptimeSeconds: num(source, 'uptime'),
  };
}

function numbers(value: unknown): number[] {
  return Array.isArray(value)
    ? value.filter((item): item is number => typeof item === 'number' && Number.isFinite(item))
    : [];
}

function parseDisks(value: unknown): DiskRow[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const rows: DiskRow[] = [];
  for (const item of value) {
    const source = record(item);
    if (source == null) {
      continue;
    }
    const total = num(source, 'total');
    const path = text(source, 'path');
    if (total <= 0 || path == null) {
      continue;
    }
    rows.push({
      path,
      device: text(source, 'device'),
      total,
      used: num(source, 'used'),
      percent: num(source, 'usedPercent'),
    });
  }
  return rows;
}

/** The dashboard ring always represents the root mount. */
export function rootDisk(disks: readonly DiskRow[]): DiskRow | undefined {
  return disks.find((disk) => disk.path === '/') ?? disks[0];
}

export function parseProcessRows(data: unknown): ProcessRow[] {
  if (!Array.isArray(data)) {
    return [];
  }
  const rows: ProcessRow[] = [];
  for (const item of data) {
    const source = record(item);
    if (source == null) {
      continue;
    }
    const pid = num(source, 'pid');
    const name = text(source, 'name');
    if (pid <= 0 || name == null) {
      continue;
    }
    rows.push({
      pid,
      name,
      user: text(source, 'user'),
      cpuPercent: num(source, 'percent'),
      memMB: Math.round((num(source, 'memory') / (1024 * 1024)) * 10) / 10,
    });
  }
  return rows;
}
