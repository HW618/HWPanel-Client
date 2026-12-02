import { NativeModule, requireNativeModule } from 'expo';

export interface HwpTransportRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  /**
   * Optional per-request TLS self-signed opt-in scoped strictly to this
   * request's `host:port`. When provided, native skips the shared trust store.
   */
  allowSelfSigned?: boolean;
}

export interface HwpTransportResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
  /** One entry per Set-Cookie header; never split a joined header on commas. */
  setCookieHeaders: string[];
  /** `timeout` | `tls` | `network` when the request never produced a response. */
  errorCode?: string;
  errorMessage?: string;
}

export interface HwpWebSocketRequest {
  url: string;
  headers: Record<string, string>;
  /**
   * Per-connection TLS self-signed opt-in scoped strictly to this socket's
   * `host:port`. Defaults to `false` (strict system trust) and never reads the
   * shared trust store.
   */
  allowSelfSigned?: boolean;
}

export interface HwpWebSocketEvent {
  /** Socket id returned by `openWebSocket`. */
  id: string;
  type: 'message' | 'close';
  /** Text frame payload for `message` events. */
  data?: string;
  code?: number;
  reason?: string;
}

export interface HwpEventStreamRequest {
  url: string;
  headers: Record<string, string>;
  /** Defaults to GET for backward-compatible log streams. */
  method?: string;
  body?: string;
  /**
   * Per-connection TLS self-signed opt-in scoped strictly to this stream's
   * `host:port`. Defaults to `false` (strict system trust) and never reads the
   * shared trust store.
   */
  allowSelfSigned?: boolean;
}

export interface HwpEventStreamEvent {
  /** Stream id returned by `openEventStream`. */
  id: string;
  type: 'open' | 'chunk' | 'close' | 'error';
  /** UTF-8 text chunk for `chunk` events. */
  data?: string;
  /** HTTP status code on `open` or HTTP/content-type `error` events. */
  status?: number;
  /** Response `Content-Type` header on `open` or `content-type` `error` events. */
  contentType?: string;
  /** `http` | `content-type` | `tls` | `timeout` | `network` on `error` events. */
  errorCode?: string;
  errorMessage?: string;
}

export declare class HwpTransportNativeModule extends NativeModule<{
  onSocketEvent: (event: HwpWebSocketEvent) => void;
  onSseEvent: (event: HwpEventStreamEvent) => void;
}> {
  readonly platform: 'ios' | 'android';
  /** Native identity, used to prove the local module is linked. */
  ping(): Promise<string>;
  /**
   * Per-instance TLS opt-in. Only this exact `host:port` pair is relaxed;
   * every other endpoint stays on system trust.
   */
  setAllowSelfSigned(host: string, port: number, enabled: boolean): Promise<void>;
  /** Sorted `host:port` keys currently relaxed. */
  getAllowedHosts(): Promise<string[]>;
  /** One HTTP request through URLSession / OkHttp with this module's trust policy. */
  request(input: HwpTransportRequest): Promise<HwpTransportResponse>;
  /** Opens a WebSocket with a per-connection `host:port` TLS policy; resolves with its id. */
  openWebSocket(input: HwpWebSocketRequest): Promise<string>;
  sendWebSocket(id: string, message: string): Promise<void>;
  closeWebSocket(id: string): Promise<void>;
  /** Opens a native SSE stream with per-connection headers and `host:port` TLS policy. */
  openEventStream(input: HwpEventStreamRequest): Promise<string>;
  /** Cancels and releases an active SSE stream; idempotent. */
  closeEventStream(id: string): Promise<void>;
}

export default requireNativeModule<HwpTransportNativeModule>('HwpTransport');
