import HwpTransport, {
  type HwpTransportRequest,
  type HwpTransportResponse,
  type HwpWebSocketEvent,
  type HwpWebSocketRequest,
} from '../../../modules/hwp-transport';

import { normalizeHost, normalizePort } from './trustKey';

export type NativeHttpRequest = HwpTransportRequest;
export type NativeHttpResponse = HwpTransportResponse;
export type NativeWebSocketRequest = HwpWebSocketRequest;
export type NativeWebSocketEvent = HwpWebSocketEvent;

/** Injectable seam: unit tests never load the native module. */
export interface TransportRuntime {
  ping?(): Promise<string>;
  request(input: NativeHttpRequest): Promise<NativeHttpResponse>;
  setAllowSelfSigned(host: string, port: number, enabled: boolean): Promise<void>;
  /** Optional so unit tests can inject a runtime without native sockets. */
  openWebSocket?(input: NativeWebSocketRequest): Promise<string>;
  sendWebSocket?(id: string, message: string): Promise<void>;
  closeWebSocket?(id: string): Promise<void>;
  addWebSocketListener?(listener: (event: NativeWebSocketEvent) => void): () => void;
}

/**
 * Thin typed facade over the local Expo module. Kept private to
 * `src/core/transport` — pages must go through `features/<domain>/api`.
 */
export const nativeTransport: TransportRuntime & {
  ping(): Promise<string>;
  getAllowedHosts(): Promise<string[]>;
} = {
  ping(): Promise<string> {
    return HwpTransport.ping();
  },

  request(input: NativeHttpRequest): Promise<NativeHttpResponse> {
    return HwpTransport.request(input);
  },

  async setAllowSelfSigned(host: string, port: number, enabled: boolean): Promise<void> {
    await HwpTransport.setAllowSelfSigned(normalizeHost(host), normalizePort(port), enabled);
  },

  getAllowedHosts(): Promise<string[]> {
    return HwpTransport.getAllowedHosts();
  },

  openWebSocket(input: NativeWebSocketRequest): Promise<string> {
    return HwpTransport.openWebSocket(input);
  },

  sendWebSocket(id: string, message: string): Promise<void> {
    return HwpTransport.sendWebSocket(id, message);
  },

  closeWebSocket(id: string): Promise<void> {
    return HwpTransport.closeWebSocket(id);
  },

  addWebSocketListener(listener: (event: NativeWebSocketEvent) => void): () => void {
    const subscription = HwpTransport.addListener('onSocketEvent', listener);
    return () => subscription.remove();
  },
};
