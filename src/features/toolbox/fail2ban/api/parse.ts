import type { Fail2banBase } from './types';

type UnknownRecord = Record<string, unknown>;

function recordOf(value: unknown): UnknownRecord {
  return typeof value === 'object' && value !== null ? (value as UnknownRecord) : {};
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function numOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** `GET /toolbox/fail2ban/base`; every flag defaults to false on malformed data. */
export function parseFail2banBase(payload: unknown): Fail2banBase {
  const item = recordOf(payload);
  return {
    banAction: textOf(item.banAction),
    banTime: textOf(item.banTime),
    findTime: textOf(item.findTime),
    isActive: item.isActive === true,
    isEnable: item.isEnable === true,
    isExist: item.isExist === true,
    logPath: textOf(item.logPath),
    maxRetry: numOf(item.maxRetry),
    port: numOf(item.port),
    version: textOf(item.version),
  };
}

/**
 * `POST /toolbox/fail2ban/search` returns a bare string array. Duplicates are
 * removed and empty entries dropped; order is preserved so the panel's list
 * round-trips unchanged.
 */
export function parseFail2banList(payload: unknown): string[] {
  if (!Array.isArray(payload)) {
    return [];
  }
  const seen = new Set<string>();
  const ips: string[] = [];
  for (const entry of payload) {
    if (typeof entry !== 'string') {
      continue;
    }
    const ip = entry.trim();
    if (ip.length === 0 || seen.has(ip)) {
      continue;
    }
    seen.add(ip);
    ips.push(ip);
  }
  return ips;
}
