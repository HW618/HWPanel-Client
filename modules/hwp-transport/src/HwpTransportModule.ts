import { NativeModule, requireNativeModule } from 'expo';

export interface HwpTransportRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
  timeoutMs?: number;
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

export declare class HwpTransportNativeModule extends NativeModule<{
  onSocketEvent: (event: HwpWebSocketEvent) => void;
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
  /** Opens a WebSocket with the same per-host TLS policy; resolves with its id. */
  openWebSocket(input: HwpWebSocketRequest): Promise<string>;
  sendWebSocket(id: string, message: string): Promise<void>;
  closeWebSocket(id: string): Promise<void>;
}

export default requireNativeModule<HwpTransportNativeModule>('HwpTransport');
