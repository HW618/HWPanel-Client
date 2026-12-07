import type { SshLoginLog } from '@/features/logs/api/types';

/**
 * Pure helpers for the SSH-log → Fail2ban batch flow.
 *
 * The panel has no server-side user/IP/time filter for `/hosts/ssh/log`, so
 * every rule here runs on the bounded page the caller already fetched.
 */

export type BatchSkipReason = 'whitelist' | 'banned' | 'private';

export interface BatchCandidate {
  address: string;
  count: number;
  /** ISO values; empty when the panel returned no parseable date. */
  firstSeen: string;
  lastSeen: string;
  firstSeenLabel: string;
  lastSeenLabel: string;
  users: string[];
  /** Whitelisted or already-banned addresses cannot be selected. */
  disabled: boolean;
  reason?: BatchSkipReason;
  /** "Select all" includes normal candidates but leaves private addresses opt-in. */
  selectAllEligible: boolean;
}

export interface ObservedValue {
  value: string;
  count: number;
}

export interface BatchCoverage {
  from: string;
  fromIso: string;
  to: string;
  toIso: string;
}

export interface BatchAggregation {
  candidates: BatchCandidate[];
  observedUsers: ObservedValue[];
  observedIps: ObservedValue[];
  /** Failed records with a non-empty address in the fetched page. */
  scanned: number;
  /** Records skipped because a time window was set but the date was missing. */
  missingTime: number;
  coverage: BatchCoverage | null;
}

export interface BatchFilterOptions {
  /** Minimum failed attempts per address; values below 1 are clamped. */
  minFailures: number;
  /** `null` means no time window beyond the fetched page. */
  windowMs: number | null;
  excludedUsers: readonly string[];
  excludedIps: readonly string[];
  banned: readonly string[];
  ignore: readonly string[];
  now: number;
}

interface ParsedIp {
  family: 4 | 6;
  value: bigint;
}

const PRIVATE_CIDRS = [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.168.0.0/16',
  '::/128',
  '::1/128',
  'fc00::/7',
  'fe80::/10',
] as const;

function parseIpv4(value: string): bigint | null {
  const parts = value.split('.');
  if (parts.length !== 4) {
    return null;
  }
  let result = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const octet = Number(part);
    if (octet > 255) {
      return null;
    }
    result = (result << 8n) | BigInt(octet);
  }
  return result;
}

function expandIpv4Tail(value: string): string | null {
  const lastColon = value.lastIndexOf(':');
  if (lastColon === -1) {
    return value;
  }
  const tail = value.slice(lastColon + 1);
  if (!tail.includes('.')) {
    return value;
  }
  const ipv4 = parseIpv4(tail);
  if (ipv4 == null) {
    return null;
  }
  const high = (ipv4 >> 16n) & 0xffffn;
  const low = ipv4 & 0xffffn;
  return `${value.slice(0, lastColon + 1)}${high.toString(16)}:${low.toString(16)}`;
}

function parseIpv6(raw: string): bigint | null {
  const zone = raw.indexOf('%');
  let value = (zone === -1 ? raw : raw.slice(0, zone)).trim();
  if (value.length === 0) {
    return null;
  }
  const expanded = expandIpv4Tail(value);
  if (expanded == null) {
    return null;
  }
  value = expanded;

  const doubleColon = value.indexOf('::');
  if (doubleColon !== -1 && value.indexOf('::', doubleColon + 1) !== -1) {
    return null;
  }

  let groups: string[];
  if (doubleColon === -1) {
    groups = value.split(':');
  } else {
    const head = value.slice(0, doubleColon);
    const tail = value.slice(doubleColon + 2);
    const headGroups = head.length > 0 ? head.split(':') : [];
    const tailGroups = tail.length > 0 ? tail.split(':') : [];
    const missing = 8 - headGroups.length - tailGroups.length;
    if (missing < 0) {
      return null;
    }
    groups = [...headGroups, ...Array<string>(missing).fill('0'), ...tailGroups];
  }

  if (groups.length !== 8) {
    return null;
  }
  let result = 0n;
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(group)) {
      return null;
    }
    result = (result << 16n) | BigInt(parseInt(group, 16));
  }
  return result;
}

function parseIp(raw: string): ParsedIp | null {
  const value = raw.trim();
  if (value.length === 0) {
    return null;
  }
  if (value.includes(':')) {
    const parsed = parseIpv6(value);
    return parsed == null ? null : { family: 6, value: parsed };
  }
  const parsed = parseIpv4(value);
  return parsed == null ? null : { family: 4, value: parsed };
}

/** True when `ip` is inside `cidr`; a bare address behaves as /32 or /128. */
export function ipInCidr(ip: string, cidr: string): boolean {
  const parts = cidr.trim().split('/');
  if (parts.length > 2 || (parts.length === 2 && (parts[1] ?? '').trim().length === 0)) {
    return false;
  }
  const target = parseIp(ip);
  const network = parseIp(parts[0] ?? '');
  if (target == null || network == null || target.family !== network.family) {
    return false;
  }
  const maxBits = target.family === 4 ? 32 : 128;
  const prefix = parts.length === 1 ? maxBits : Number(parts[1]);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > maxBits) {
    return false;
  }
  const shift = BigInt(maxBits - prefix);
  return target.value >> shift === network.value >> shift;
}

/** Exact or CIDR match against a panel list (blacklist / whitelist). */
export function isIpInList(ip: string, entries: readonly string[]): boolean {
  const value = ip.trim();
  if (value.length === 0) {
    return false;
  }
  return entries.some((entry) => entry.trim() === value || ipInCidr(value, entry));
}

/** RFC1918, loopback, link-local, CGNAT and their IPv6 equivalents. */
export function isPrivateIp(raw: string): boolean {
  const value = raw.trim();
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(value);
  if (mapped != null) {
    return isPrivateIp(mapped[1] ?? '');
  }
  return PRIVATE_CIDRS.some((cidr) => ipInCidr(value, cidr));
}

function countOf(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function observedOf(map: Map<string, number>): ObservedValue[] {
  return [...map.entries()]
    .map(([value, count]) => ({ count, value }))
    .sort((left, right) => right.count - left.count || left.value.localeCompare(right.value));
}

interface FailureGroup {
  address: string;
  count: number;
  users: Set<string>;
  firstTime: number;
  lastTime: number;
  firstLabel: string;
  lastLabel: string;
}

function isFailed(item: SshLoginLog): boolean {
  return item.status.trim().toLowerCase() === 'failed';
}

/**
 * Filters and groups failed SSH logins into per-address candidates.
 * Order: failure count desc, latest failure desc, address asc.
 */
export function aggregateSshFailures(
  items: readonly SshLoginLog[],
  options: BatchFilterOptions,
): BatchAggregation {
  const minFailures = Math.max(1, Math.floor(options.minFailures));
  const excludedUsers = new Set(
    options.excludedUsers.map((value) => value.trim()).filter((value) => value.length > 0),
  );
  const excludedIps = new Set(
    options.excludedIps.map((value) => value.trim()).filter((value) => value.length > 0),
  );
  const windowStart = options.windowMs == null ? null : options.now - options.windowMs;

  let scanned = 0;
  let missingTime = 0;
  let coverageFrom: { iso: string; label: string; time: number } | null = null;
  let coverageTo: { iso: string; label: string; time: number } | null = null;
  const observedUsers = new Map<string, number>();
  const observedIps = new Map<string, number>();
  const groups = new Map<string, FailureGroup>();

  for (const item of items) {
    if (!isFailed(item)) {
      continue;
    }
    const address = item.address.trim();
    if (address.length === 0) {
      continue;
    }
    scanned += 1;

    const iso = item.dateIso.trim() || item.date.trim();
    const parsed = iso.length > 0 ? Date.parse(iso) : Number.NaN;
    const time = Number.isFinite(parsed) ? parsed : null;

    if (windowStart != null) {
      if (time == null) {
        missingTime += 1;
        continue;
      }
      if (time < windowStart) {
        continue;
      }
    }

    if (time != null) {
      const isoValue = new Date(time).toISOString();
      if (coverageFrom == null || time < coverageFrom.time) {
        coverageFrom = { iso: isoValue, label: item.date, time };
      }
      if (coverageTo == null || time > coverageTo.time) {
        coverageTo = { iso: isoValue, label: item.date, time };
      }
    }

    const user = item.user.trim();
    if (user.length > 0) {
      countOf(observedUsers, user);
    }
    countOf(observedIps, address);

    if (excludedUsers.has(user) || excludedIps.has(address)) {
      continue;
    }

    const existing = groups.get(address);
    if (existing == null) {
      groups.set(address, {
        address,
        count: 1,
        firstLabel: item.date,
        firstTime: time ?? 0,
        lastLabel: item.date,
        lastTime: time ?? 0,
        users: new Set(user.length > 0 ? [user] : []),
      });
      continue;
    }

    existing.count += 1;
    if (user.length > 0) {
      existing.users.add(user);
    }
    if (time != null) {
      if (existing.firstTime === 0 || time < existing.firstTime) {
        existing.firstTime = time;
        existing.firstLabel = item.date;
      }
      if (time > existing.lastTime) {
        existing.lastTime = time;
        existing.lastLabel = item.date;
      }
    }
  }

  const candidates: BatchCandidate[] = [];
  for (const group of groups.values()) {
    if (group.count < minFailures) {
      continue;
    }
    const whitelisted = isIpInList(group.address, options.ignore);
    const banned = isIpInList(group.address, options.banned);
    const privateIp = isPrivateIp(group.address);
    const reason: BatchSkipReason | undefined = whitelisted
      ? 'whitelist'
      : banned
        ? 'banned'
        : privateIp
          ? 'private'
          : undefined;
    candidates.push({
      address: group.address,
      count: group.count,
      disabled: whitelisted || banned,
      firstSeen: group.firstTime > 0 ? new Date(group.firstTime).toISOString() : '',
      firstSeenLabel: group.firstLabel,
      lastSeen: group.lastTime > 0 ? new Date(group.lastTime).toISOString() : '',
      lastSeenLabel: group.lastLabel,
      reason,
      selectAllEligible: reason !== 'whitelist' && reason !== 'banned' && reason !== 'private',
      users: [...group.users].sort(),
    });
  }

  candidates.sort(
    (left, right) =>
      right.count - left.count ||
      (Date.parse(right.lastSeen) || 0) - (Date.parse(left.lastSeen) || 0) ||
      left.address.localeCompare(right.address),
  );

  return {
    candidates,
    coverage:
      coverageFrom != null && coverageTo != null
        ? {
            from: coverageFrom.label,
            fromIso: coverageFrom.iso,
            to: coverageTo.label,
            toIso: coverageTo.iso,
          }
        : null,
    missingTime,
    observedIps: observedOf(observedIps),
    observedUsers: observedOf(observedUsers),
    scanned,
  };
}

/**
 * `operate/sshd` replaces the whole blacklist, so the write must preserve the
 * existing entries and skip additions already covered by an existing CIDR.
 */
export function mergeBlacklist(
  existing: readonly string[],
  additions: readonly string[],
): string[] {
  const merged = [...existing];
  for (const raw of additions) {
    const ip = raw.trim();
    if (ip.length === 0 || isIpInList(ip, merged)) {
      continue;
    }
    merged.push(ip);
  }
  return merged;
}
