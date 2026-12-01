import type { ServerInput } from './types';

export type ServerInputField = 'name' | 'endpoint' | 'entrance';

/** Field-scoped validation failure; the form layer maps it to localised copy. */
export class ServerInputError extends Error {
  constructor(
    readonly field: ServerInputField,
    message: string,
  ) {
    super(message);
    this.name = 'ServerInputError';
  }
}

const NAME_MAX_LENGTH = 32;
const ABSOLUTE_URL = /^[a-z][a-z\d+.-]*:\/\//i;
const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

function parseEndpoint(raw: string): URL {
  const value = raw.trim();
  if (!value) {
    throw new ServerInputError('endpoint', 'Panel address is required');
  }

  const candidate = ABSOLUTE_URL.test(value) ? value : `https://${value}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new ServerInputError('endpoint', `Invalid panel address: ${value}`);
  }

  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    throw new ServerInputError('endpoint', 'Only http and https are supported');
  }
  if (url.username || url.password) {
    throw new ServerInputError('endpoint', 'Credentials must not be part of the address');
  }
  if (url.search || url.hash) {
    throw new ServerInputError('endpoint', 'Query strings and fragments are not allowed');
  }
  // A panel path is expressed through `entrance`, never the base URL.
  if (url.pathname !== '' && url.pathname !== '/') {
    throw new ServerInputError('endpoint', 'The panel address must not contain a path');
  }

  return url;
}

/** `https` by default, no trailing slash, port preserved, path/query rejected. */
export function normalizeEndpoint(raw: string): string {
  const url = parseEndpoint(raw);
  return `${url.protocol}//${url.host}`;
}

/** Trims whitespace and surrounding slashes; empty becomes `undefined`. */
export function normalizeEntrance(raw?: string): string | undefined {
  const value = raw?.trim().replace(/^\/+|\/+$/g, '') ?? '';
  if (!value) {
    return undefined;
  }
  if (/[\s?#]/.test(value)) {
    throw new ServerInputError('entrance', 'The security entrance is malformed');
  }
  return value;
}

export interface NormalizedServerInput {
  name: string;
  endpoint: string;
  entrance?: string;
  allowSelfSigned: boolean;
  authMode: ServerInput['authMode'];
}

export function normalizeServerInput(input: ServerInput): NormalizedServerInput {
  const name = input.name.trim();
  if (name.length < 1 || name.length > NAME_MAX_LENGTH) {
    throw new ServerInputError('name', `Server name must be 1-${NAME_MAX_LENGTH} characters`);
  }

  return {
    allowSelfSigned: input.allowSelfSigned ?? false,
    authMode: input.authMode,
    endpoint: normalizeEndpoint(input.endpoint),
    entrance: normalizeEntrance(input.entrance),
    name,
  };
}
