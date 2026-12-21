/** Containers (contracts/api/container.md). */

export type ContainerState =
  'created' | 'running' | 'paused' | 'restarting' | 'removing' | 'exited' | 'dead';

export type ContainerFilter = 'all' | 'running' | 'stopped' | 'abnormal';

/** Panel operation names; `remove` is the delete wire value. */
export type ContainerAction = 'start' | 'stop' | 'restart' | 'remove';

export interface ContainerPort {
  host: string;
  container: string;
  protocol: string;
}

export interface ContainerStats {
  cpuPercent: number;
  memMB: number;
  memPercent: number;
}

export interface ContainerSummary {
  id: string;
  name: string;
  image: string;
  state: string;
  runTime: string;
  createdAt: string;
  ports: ContainerPort[];
  isFromCompose: boolean;
  stats?: ContainerStats;
}

/** One network attachment; `ip` is the address allocated in it ('' when the panel omits it). */
export interface ContainerNetwork {
  name: string;
  ip: string;
}

/** One bind/volume mount: host `source` → container `target`, access `mode` (e.g. rw). */
export interface ContainerMount {
  source: string;
  target: string;
  mode: string;
}

export interface ContainerDetail extends ContainerSummary {
  restartPolicy: string;
  networks: ContainerNetwork[];
  mounts: ContainerMount[];
  envs: { key: string; value: string; sensitive: boolean }[];
}

export interface ContainerStatusCounts {
  all: number;
  running: number;
  stopped: number;
  abnormal: number;
}

/** Compose project row (contracts/api/compose.md). */
export interface ComposeSummary {
  name: string;
  /** First compose file; the panel may return several comma-separated paths. */
  path: string;
  paths: string[];
  configFile: string;
  workdir: string;
  total: number;
  running: number;
  updatedAt: string;
  /** Contents of the compose project's `.env`; echoed back on save so it is not truncated. */
  env: string;
  containers: { name: string; state: string }[];
}
