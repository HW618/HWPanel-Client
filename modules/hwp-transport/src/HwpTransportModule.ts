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

export declare class HwpTransportNativeModule extends NativeModule {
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
}

export default requireNativeModule<HwpTransportNativeModule>('HwpTransport');
