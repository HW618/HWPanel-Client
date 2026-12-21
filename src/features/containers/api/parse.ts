import type {
  ContainerDetail,
  ContainerMount,
  ContainerNetwork,
  ContainerPort,
  ContainerStats,
  ContainerStatusCounts,
  ContainerSummary,
} from './types';

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  return typeof value === 'string' ? value : '';
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function num(source: Record<string, unknown>, key: string): number {
  const value = source[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** `0.0.0.0:8080->80/tcp` (and the `:::8080` IPv6 twin) → one binding. */
export function parsePorts(raw: unknown): ContainerPort[] {
  const ports: ContainerPort[] = [];
  const seen = new Set<string>();

  for (const entry of list(raw)) {
    if (typeof entry !== 'string') {
      continue;
    }
    const match = /^(?:\[?[0-9a-f:.]*\]?:)?(\d+)->(\d+)\/(\w+)$/i.exec(entry.trim());
    if (match == null) {
      continue;
    }
    const [, host, container, protocol] = match;
    const key = `${container}/${protocol}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    ports.push({ container: container!, host: host!, protocol: (protocol ?? 'tcp').toLowerCase() });
  }

  return ports;
}

const SENSITIVE_KEY = /(password|passwd|secret|token|api[_-]?key|private[_-]?key)/i;

function isSensitiveEnv(key: string): boolean {
  return SENSITIVE_KEY.test(key);
}

/** Search page: `{total, items}`; `items` is null on an empty panel. */
export function parseContainerItems(data: unknown): ContainerSummary[] {
  const page = record(data);
  if (page == null) {
    return [];
  }

  const rows: ContainerSummary[] = [];
  for (const entry of list(page.items)) {
    const item = record(entry);
    if (item == null || text(item, 'name').length === 0) {
      continue;
    }
    rows.push({
      createdAt: text(item, 'createTime'),
      id: text(item, 'containerID'),
      image: text(item, 'imageName'),
      isFromCompose: item.isFromCompose === true,
      name: text(item, 'name'),
      ports: parsePorts(item.ports),
      runTime: text(item, 'runTime'),
      state: text(item, 'state'),
    });
  }
  return rows;
}

/** `POST /containers/list` → a name→state map used to complete the detail view. */
export function parseContainerStates(data: unknown): Map<string, string> {
  const states = new Map<string, string>();
  for (const entry of list(data)) {
    const item = record(entry);
    if (item == null) {
      continue;
    }
    const name = text(item, 'name');
    if (name.length === 0) {
      continue;
    }
    states.set(name, text(item, 'state'));
  }
  return states;
}

/** `GET /containers/list/stats` → per-name CPU/memory for the list badges. */
export function parseListStats(data: unknown): Map<string, ContainerStats> {
  const stats = new Map<string, ContainerStats>();
  for (const entry of list(data)) {
    const item = record(entry);
    if (item == null) {
      continue;
    }
    const name = text(item, 'containerName');
    if (name.length === 0) {
      continue;
    }
    stats.set(name, {
      cpuPercent: num(item, 'cpuPercent'),
      memMB: round1(num(item, 'memoryUsage') / (1024 * 1024)),
      memPercent: num(item, 'memoryPercent'),
    });
  }
  return stats;
}

export function parseStatusCounts(data: unknown): ContainerStatusCounts {
  const source = record(data) ?? {};
  const running = num(source, 'running');
  const stopped = num(source, 'paused') + num(source, 'exited') + num(source, 'created');
  const abnormal = num(source, 'restarting') + num(source, 'removing') + num(source, 'dead');
  const all = num(source, 'containerCount') || running + stopped + abnormal;

  return { abnormal, all, running, stopped };
}

export function parseContainerDetail(name: string, data: unknown): ContainerDetail {
  const source = record(data) ?? {};

  const envs = list(source.env).flatMap((entry) => {
    if (typeof entry !== 'string') {
      return [];
    }
    const separator = entry.indexOf('=');
    if (separator <= 0) {
      return [];
    }
    const key = entry.slice(0, separator);
    return [{ key, sensitive: isSensitiveEnv(key), value: entry.slice(separator + 1) }];
  });

  const networks: ContainerNetwork[] = list(source.networks).flatMap((entry) => {
    if (typeof entry === 'string') {
      return entry.length > 0 ? [{ ip: entry, name: '' }] : [];
    }
    const network = record(entry);
    if (network == null) {
      return [];
    }
    const ip = text(network, 'ipv4') || text(network, 'ipv6') || text(network, 'ip');
    return [{ ip, name: text(network, 'network') || text(network, 'name') }];
  });

  // TODO(verify): volumes key names are unconfirmed against a real panel.
  // Accept the documented keys plus aliases and "source:target:mode" strings
  // until a captured payload settles the shape (contracts/api/container.md).
  const mounts: ContainerMount[] = list(source.volumes).flatMap((entry) => {
    if (typeof entry === 'string') {
      const parts = entry.split(':');
      if (parts.length < 2) {
        return [];
      }
      return [{ mode: parts[2] ?? '', source: parts[0] ?? '', target: parts[1] ?? '' }];
    }
    const volume = record(entry);
    if (volume == null) {
      return [];
    }
    return [
      {
        mode: text(volume, 'mode'),
        source: text(volume, 'source') || text(volume, 'hostPath') || text(volume, 'path'),
        target:
          text(volume, 'target') || text(volume, 'destination') || text(volume, 'containerPath'),
      },
    ];
  });

  const ports = list(source.exposedPorts).flatMap((entry) => {
    const port = record(entry);
    if (port == null) {
      return [];
    }
    return [
      {
        container: text(port, 'containerPort'),
        host: text(port, 'hostPort'),
        protocol: text(port, 'protocol'),
      },
    ];
  });

  return {
    createdAt: '',
    envs,
    id: '',
    image: text(source, 'image'),
    isFromCompose: false,
    mounts,
    name: text(source, 'name') || name,
    networks,
    ports,
    restartPolicy: text(source, 'restartPolicy'),
    runTime: '',
    state: '',
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
