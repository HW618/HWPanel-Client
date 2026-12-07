import type { PanelEnvelope } from '@/contracts/envelope';
import type { PanelError, PanelErrorKind } from '@/contracts/errors';
import { i18n } from '@/core/i18n';

import { accessKindOf } from './permission';

/**
 * Single place where transport/native failures become user-facing copy.
 * `contracts/domain/errors.md` requires our own Chinese copy first and the
 * upstream message appended after it, except when the message is an upstream
 * error key (those are debug identifiers, never UI copy).
 */

type ErrorCopyKey =
  | 'network'
  | 'timeout'
  | 'tls'
  | 'entrance'
  | 'auth'
  | 'authSessionExpired'
  | 'permission'
  | 'unsupported'
  | 'captcha'
  | 'mfa'
  | 'forbiddenIp'
  | 'clockSkew'
  | 'version'
  | 'business'
  | 'unknown'
  | 'panel.apiDisabled'
  | 'panel.apiKeyInvalid';

const DEFAULT_COPY: Record<PanelErrorKind, ErrorCopyKey> = {
  network: 'network',
  timeout: 'timeout',
  tls: 'tls',
  entrance: 'entrance',
  auth: 'auth',
  permission: 'permission',
  unsupported: 'unsupported',
  captcha: 'captcha',
  mfa: 'mfa',
  'forbidden-ip': 'forbiddenIp',
  'clock-skew': 'clockSkew',
  version: 'version',
  business: 'business',
  unknown: 'unknown',
};

const COPY_KEY = {
  network: 'errors.network',
  timeout: 'errors.timeout',
  tls: 'errors.tls',
  entrance: 'errors.entrance',
  auth: 'errors.auth',
  authSessionExpired: 'errors.authSessionExpired',
  permission: 'errors.permission.message',
  unsupported: 'errors.unsupported.message',
  captcha: 'errors.captcha',
  mfa: 'errors.mfa',
  forbiddenIp: 'errors.forbiddenIp',
  clockSkew: 'errors.clockSkew',
  version: 'errors.version',
  business: 'errors.business',
  unknown: 'errors.unknown',
  'panel.apiDisabled': 'errors.panel.apiDisabled',
  'panel.apiKeyInvalid': 'errors.panel.apiKeyInvalid',
} as const;

const RETRYABLE: Record<PanelErrorKind, boolean> = {
  network: true,
  timeout: true,
  tls: true,
  entrance: false,
  auth: false,
  permission: false,
  unsupported: false,
  captcha: true,
  mfa: true,
  'forbidden-ip': false,
  'clock-skew': true,
  version: true,
  business: true,
  unknown: true,
};

export interface CreatePanelErrorInput {
  kind: PanelErrorKind;
  panelCode?: string;
  status?: number;
  upstreamMessage?: string;
  retryable?: boolean;
  /** Internal override; defaults to the copy that matches `kind`. */
  copyKey?: ErrorCopyKey;
}

export function createPanelError(input: CreatePanelErrorInput): PanelError {
  const copyKey =
    input.copyKey ??
    (input.panelCode != null ? copyKeyForPanelCode(input.panelCode) : DEFAULT_COPY[input.kind]);
  const base = copy(copyKey);
  const upstream = appendableUpstream(input.upstreamMessage);

  return {
    kind: input.kind,
    panelCode: input.panelCode,
    status: input.status,
    message: upstream == null ? base : `${base}：${upstream}`,
    retryable: input.retryable ?? RETRYABLE[input.kind],
  };
}

/** Maps the API-Key failure keys from contracts/api/auth.md §3.1. */
export function classifyPanelCode(message: string): PanelErrorKind | null {
  if (message.includes('ErrApiConfigStatusInvalid')) {
    return 'auth';
  }
  if (message.includes('ErrApiConfigKeyTimeInvalid')) {
    return 'clock-skew';
  }
  if (message.includes('ErrApiConfigKeyInvalid')) {
    return 'auth';
  }
  if (message.includes('ErrApiConfigIPInvalid')) {
    return 'forbidden-ip';
  }
  return null;
}

/** Best-effort classification of unkeyed panel messages (verified on v2.5.1). */
export function classifyAuthMessage(message: string): PanelErrorKind {
  return classifyAuthDetail(message).kind;
}

interface AuthClassification {
  kind: PanelErrorKind;
  copyKey?: ErrorCopyKey;
}

function classifyAuthDetail(message: string, code?: number): AuthClassification {
  // IP restrictions can arrive with 401/403 and must win over permission copy.
  if (/ip[^\n]*(allow|white|denied|invalid|not|whitelist)|白名单|IP\s*不在/i.test(message)) {
    return { kind: 'forbidden-ip' };
  }
  const access = accessKindOf({ message });
  if (access != null) {
    return { kind: access };
  }
  if (/api access disabled/i.test(message)) {
    return { copyKey: 'panel.apiDisabled', kind: 'auth' };
  }
  if (/invalid api key/i.test(message)) {
    return { copyKey: 'panel.apiKeyInvalid', kind: 'auth' };
  }
  if (/^ErrAuth$/i.test(message.trim())) {
    // Wrong username/password is a credential error, not an expired session.
    return { copyKey: 'auth', kind: 'auth' };
  }
  if (/entrance|安全入口|入口/i.test(message)) {
    return { kind: 'entrance' };
  }
  if (/mfa|otp|totp|两步|动态码/i.test(message)) {
    return { kind: 'mfa' };
  }
  if (/captcha|验证码/i.test(message)) {
    return { kind: 'captcha' };
  }
  if (/timestamp|time[^\n]*expired|clock|时间戳|时间[^\n]*过期/i.test(message)) {
    return { kind: 'clock-skew' };
  }
  if (code === 403) {
    return { kind: 'permission' };
  }
  return { kind: 'auth' };
}

export function errorFromEnvelope(envelope: PanelEnvelope<unknown>, status: number): PanelError {
  const panelCode = extractPanelCode(envelope.message);

  if (panelCode != null) {
    const kind = classifyPanelCode(panelCode) ?? 'auth';
    return createPanelError({
      kind,
      panelCode,
      status,
      copyKey: copyKeyForPanelCode(panelCode),
      upstreamMessage: envelope.message,
    });
  }

  // 401/403 first: an "IP access denied" 401 is forbidden-ip, not permission.
  if (envelope.code === 401 || envelope.code === 403) {
    const detail = classifyAuthDetail(envelope.message, envelope.code);
    return createPanelError({
      kind: detail.kind,
      status,
      copyKey: detail.copyKey ?? (detail.kind === 'auth' ? 'authSessionExpired' : undefined),
      upstreamMessage: envelope.message,
    });
  }

  // Permission / unsupported must not be reported as an expired session
  // (contracts/domain/errors.md §2, roadmap R1).
  const access = accessKindOf({
    code: envelope.code,
    message: envelope.message,
    status,
  });
  if (access != null) {
    return createPanelError({
      kind: access,
      status,
      upstreamMessage: envelope.message,
    });
  }

  if (envelope.code >= 500) {
    return createPanelError({ kind: 'business', status, upstreamMessage: envelope.message });
  }

  return createPanelError({ kind: 'business', status, upstreamMessage: envelope.message });
}

/** Network-layer failure reported by `hwp-transport`, with no HTTP body. */
export function nativeFailure(code: string | undefined, upstreamMessage?: string): PanelError {
  const kind: PanelErrorKind = code === 'timeout' ? 'timeout' : code === 'tls' ? 'tls' : 'network';
  return createPanelError({ kind, upstreamMessage });
}

function copy(key: ErrorCopyKey): string {
  return i18n.t(COPY_KEY[key]);
}

function copyKeyForPanelCode(panelCode: string): ErrorCopyKey {
  if (panelCode.includes('ErrApiConfigStatusInvalid')) {
    return 'panel.apiDisabled';
  }
  if (panelCode.includes('ErrApiConfigKeyInvalid')) {
    return 'panel.apiKeyInvalid';
  }
  if (panelCode.includes('ErrApiConfigKeyTimeInvalid')) {
    return 'clockSkew';
  }
  return 'forbiddenIp';
}

function extractPanelCode(message: string): string | null {
  const match = /ErrApiConfig[A-Za-z]+/.exec(message);
  return match?.[0] ?? null;
}

/** Upstream identifiers and empty messages are not useful user copy. */
function appendableUpstream(message: string | undefined): string | null {
  const value = message?.trim() ?? '';
  if (value.length === 0 || /^Err[A-Za-z]+/.test(value)) {
    return null;
  }
  return value;
}
