import { API_KEY_HEADER } from '@/core/transport/apiKey';

/**
 * Credential redaction for logs and crash reports (AGENTS.md: "任何日志/上报
 * 前过 `redact()`"). Never send raw API-Key, password, Cookie, CSRF token or
 * session material to console/Metro/crash tooling.
 */

export const MASK = '[redacted]';

/** Whole keys whose value is always a credential. */
const SECRET_KEYS = new Set([
  'api-key',
  'api_key',
  'apikey',
  'authorization',
  'cookie',
  'set-cookie',
  'x-csrf-token',
  'password',
  'passwd',
  'pwd',
  'secret',
  'token',
  'session',
  'sessionid',
  'credential',
  'credentials',
  'private-key',
  'private_key',
  API_KEY_HEADER.toLowerCase(),
]);

function isSecretKey(key: string): boolean {
  return SECRET_KEYS.has(key.toLowerCase());
}

/**
 * Contract-required families (contracts/domain/errors.md §4): every
 * password-shaped field, the entrance value and its header, CSRF cookies,
 * and the 1Panel-Signature* headers stay masked under any prefix/suffix.
 * Family matches mask leaf values only, so a container key such as
 * `changePassword` keeps its shape and its children are judged one by one.
 */
function isSecretFamilyKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return (
    normalized.includes('password') ||
    normalized.includes('entrance') ||
    normalized.includes('csrf') ||
    normalized.includes('signature') ||
    normalized.replaceAll(/[-_]/g, '').includes('apikey') ||
    normalized === 'panel_public_key'
  );
}

const BEARER = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/g;

const INLINE =
  /((?:api[-_]?key|password|passwd|pwd|secret|access[-_]?token|refresh[-_]?token|token|sessionid|session|csrf[-_]?token|pcsrftoken|entrancecode|entrance|1panel-signature(?:-version)?|signature)\s*[=:]\s*)(?:"[^"]*"|'[^']*'|[^\s&,;"']+)/gi;

function redactString(value: string): string {
  return value
    .replace(BEARER, (_match, scheme: string) => `${scheme} ${MASK}`)
    .replace(INLINE, (_match, prefix: string) => `${prefix}${MASK}`);
}

function isPlainObject(value: object): boolean {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function walk(value: unknown): unknown {
  if (typeof value === 'string') {
    return redactString(value);
  }
  if (Array.isArray(value)) {
    return value.map(walk);
  }
  if (value instanceof Error) {
    return {
      message: redactString(value.message),
      name: value.name,
    };
  }
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'object' && value !== null && isPlainObject(value)) {
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      output[key] =
        isSecretKey(key) || (isSecretFamilyKey(key) && typeof item === 'string')
          ? MASK
          : walk(item);
    }
    return output;
  }
  return value;
}

/** Deep copy with credential values and inline `key=value` secrets masked. */
export function redact<T>(value: T): T {
  return walk(value) as T;
}

/** Redacted single line, for `console.warn`/crash breadcrumbs. */
export function redactMessage(value: unknown): string {
  const text = value instanceof Error ? value.message : String(value);
  return redactString(text);
}
