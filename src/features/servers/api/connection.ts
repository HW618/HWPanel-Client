import type { ConnectionAttemptOptions } from '@/core/auth/ConnectionAttempt';
import { ConnectionAttempt } from '@/core/auth/ConnectionAttempt';
import type { LoginCredentials } from '@/core/servers';
import { normalizeEntrance } from '@/core/transport/entrance';
import type { PanelEndpoint } from '@/core/transport/types';

export type VersionAssessment = 'compatible' | 'unverified' | 'incompatible' | 'unknown';

export interface BuildEndpointInput {
  endpoint: string;
  entrance?: string;
  allowSelfSigned?: boolean;
  authMode?: 'api-key' | 'password';
}

/**
 * Converts the normalised `ServerRecord.endpoint` into the transport shape.
 * The endpoint validator has already rejected paths/credentials/query.
 */
export function buildPanelEndpoint(input: BuildEndpointInput): PanelEndpoint {
  const url = new URL(input.endpoint);
  const scheme = url.protocol === 'http:' ? 'http' : 'https';
  return {
    allowSelfSigned: input.allowSelfSigned ?? false,
    authMode: input.authMode,
    entrance: normalizeEntrance(input.entrance),
    host: url.hostname,
    port: url.port.length > 0 ? Number(url.port) : scheme === 'https' ? 443 : 80,
    scheme,
  };
}

/**
 * PRD targets 1Panel v2.5.x. Other v2 minors are usable but unverified; v1 is
 * explicitly out of scope. An unknown probe result must stay silent.
 */
export function assessPanelVersion(version: string | undefined): VersionAssessment {
  if (version == null || version.trim().length === 0) {
    return 'unknown';
  }
  const match = /^v?(\d+)\.(\d+)/i.exec(version.trim());
  if (match == null) {
    return 'incompatible';
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  if (major !== 2) {
    return 'incompatible';
  }
  return minor === 5 ? 'compatible' : 'unverified';
}

export interface StartConnectionInput {
  endpoint: PanelEndpoint;
  authMode: 'api-key' | 'password';
  apiKey?: string;
  username?: string;
  password?: string;
  sessionSnapshot?: unknown;
}

export function startConnection(input: StartConnectionInput): ConnectionAttempt {
  const options: ConnectionAttemptOptions = {
    apiKey: input.apiKey,
    authMode: input.authMode,
    endpoint: input.endpoint,
    password: input.password,
    sessionSnapshot: input.sessionSnapshot,
    username: input.username,
  };
  return new ConnectionAttempt(options);
}

export function loginCredentials(input: StartConnectionInput): LoginCredentials | undefined {
  if (input.username == null || input.password == null) {
    return undefined;
  }
  return { password: input.password, username: input.username };
}
