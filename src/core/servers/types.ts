import type { PanelErrorKind } from '@/contracts/errors';

export type ServerAuthMode = 'api-key' | 'password';

export interface ServerRecord {
  /** UUID generated on this device; never reused. */
  id: string;
  /** 1–32 characters. */
  name: string;
  /** Normalised base URL without a trailing slash. */
  endpoint: string;
  /** Normalised entrance without surrounding slashes. */
  entrance?: string;
  allowSelfSigned: boolean;
  authMode: ServerAuthMode;
  isDefault: boolean;
  createdAt: string;
  lastSeenAt?: string;
  lastError?: { kind: PanelErrorKind; message: string; at: string };
  panelVersion?: string;
  hostname?: string;
}

export interface ServerInput {
  name: string;
  endpoint: string;
  entrance?: string;
  allowSelfSigned?: boolean;
  authMode: ServerAuthMode;
}

export type Entry =
  | { kind: 'servers-empty' }
  | { kind: 'servers-list' }
  | { kind: 'dashboard'; serverId: string };
