/**
 * Transport abstraction required by `docs/architecture.md` §2.
 *
 * Business code (features/*) depends on this interface only; the native
 * implementation lives in `modules/hwp-transport`. Real requests are added in
 * T05 — T01 only proves the module is linked and the per-instance TLS policy
 * can be configured.
 */

import type { CookieJar } from './cookieJar';
import type { TransportOutcome } from './envelope';

/** contracts/api/auth.md §6. */
export type AuthMode = 'api-key' | 'password';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface PanelEndpoint {
  /** `https` by default; plain HTTP is allowed by the product contract. */
  scheme: 'http' | 'https';
  /** Hostname without scheme or port, e.g. `panel.example.com` or `192.168.1.10`. */
  host: string;
  port: number;
  /**
   * Explicit opt-in for a self-signed certificate. The native side relaxes
   * trust for this `host:port` pair only; default is strict validation.
   */
  allowSelfSigned: boolean;
  /** Normalised security entrance (no surrounding slashes); sent as a login header only. */
  entrance?: string;
  authMode?: AuthMode;
}

export interface TransportRequest {
  method: HttpMethod;
  /** Path relative to `/api/v2`, e.g. `/core/auth/login`. */
  path: string;
  /** JSON-serialisable body; omitted for GET. */
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export interface TransportAuth {
  authMode: AuthMode;
  /** API-Key signing material read from the vault by the caller. */
  apiKey?: string;
  cookieJar?: CookieJar;
  /** Overrides `PanelEndpoint.entrance` when present. */
  entrance?: string;
}

export interface OpenWebSocketRequest {
  /** Path relative to `/api/v2`, e.g. `/process/ws`. */
  path: string;
  onMessage: (data: string) => void;
  onClose: (reason?: string) => void;
}

export interface PanelSocket {
  readonly id: string;
  send(message: string): Promise<void>;
  close(): Promise<void>;
}

export interface OpenLogStreamRequest {
  /** Path relative to `/api/v2`, including the query string. */
  path: string;
  method?: 'GET' | 'POST';
  body?: unknown;
  /** Abort to release the SSE connection. */
  signal: AbortSignal;
}

export interface PanelTransport {
  readonly endpoint: PanelEndpoint;
  readonly cookieJar: CookieJar;
  /** Returns the native implementation identity, used to prove the module is linked. */
  ping(): Promise<string>;
  /** Pushes this instance's trust decision to the native layer. */
  applyTrustPolicy(): Promise<void>;
  /** Executes one request and converts transport failures into `PanelError`. */
  request<T>(request: TransportRequest): Promise<TransportOutcome<T>>;
  /**
   * Opens a WebSocket on the same origin with the same auth/TLS policy
   * (contracts/api/monitor.md §4, U5: `/process/ws`).
   */
  openWebSocket(request: OpenWebSocketRequest): Promise<PanelSocket>;
  /**
   * Opens the SSE log stream on the same origin with the same headers
   * (contracts/api/container.md §4). Lines are already base64-decoded.
   */
  openLogStream(request: OpenLogStreamRequest): Promise<AsyncGenerator<string>>;
}
