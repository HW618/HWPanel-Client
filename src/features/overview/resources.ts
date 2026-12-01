import type { DiskRow, ResourceSnapshot } from './api/types';
import { rootDisk } from './api/parse';

export interface RemainingResource {
  availableBytes: number;
  availablePercent: number;
  usedPercent: number;
}

export interface RemainingResources {
  cpu: RemainingResource;
  memory: RemainingResource;
  disk: RemainingResource;
}

export function remainingResource(
  total: number,
  used: number,
  usedPercent: number,
  available?: number,
): RemainingResource {
  const totalBytes = Math.max(0, Number.isFinite(total) ? total : 0);
  const usedBytes = Math.max(0, Number.isFinite(used) ? used : 0);
  const availableBytes = Math.max(
    0,
    Number.isFinite(available) ? (available ?? 0) : Math.max(0, totalBytes - usedBytes),
  );
  const availablePercent =
    totalBytes > 0 ? Math.max(0, Math.min(100, (availableBytes / totalBytes) * 100)) : 0;
  const clampedUsed = Math.max(0, Math.min(100, Number.isFinite(usedPercent) ? usedPercent : 0));
  return {
    availableBytes,
    availablePercent,
    usedPercent: clampedUsed,
  };
}

export function remainingOfSnapshot(snapshot: ResourceSnapshot): RemainingResources {
  const disk = rootDisk(snapshot.disks) ?? emptyDisk();
  return {
    cpu: {
      availableBytes: Math.max(0, 100 - snapshot.cpuPercent),
      availablePercent: Math.max(0, Math.min(100, 100 - snapshot.cpuPercent)),
      usedPercent: snapshot.cpuPercent,
    },
    disk: remainingResource(disk.total, disk.used, disk.percent),
    memory: remainingResource(
      snapshot.memory.total,
      snapshot.memory.used,
      snapshot.memory.percent,
      snapshot.memory.available,
    ),
  };
}

function emptyDisk(): DiskRow {
  return { path: '', percent: 0, total: 0, used: 0 };
}
