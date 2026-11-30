/** Overview payload types (contracts/api/monitor.md §2.1). */

export interface HostSummary {
  hostname: string;
  /** Display string, e.g. `Ubuntu 24.04.5 LTS`. */
  os: string;
  ipAddress?: string;
  cpuCores: number;
  cpuLogicalCores: number;
  cpuModelName?: string;
}

export interface DiskRow {
  path: string;
  device?: string;
  total: number;
  used: number;
  /** Raw percentage from the panel; judgement uses this value. */
  percent: number;
}

export interface ResourceSnapshot {
  cpuPercent: number;
  load: { l1: number; l5: number; l15: number };
  memory: { total: number; used: number; percent: number };
  swap: { total: number; used: number; percent: number };
  disks: DiskRow[];
  io: { readBytes: number; writeBytes: number };
  net: { sent: number; recv: number };
  uptimeSeconds: number;
}

export interface ProcessRow {
  pid: number;
  name: string;
  user?: string;
  cpuPercent: number;
  memMB: number;
}

export type ProcessSort = 'cpu' | 'memory';
