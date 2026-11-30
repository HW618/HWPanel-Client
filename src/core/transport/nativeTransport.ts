import HwpTransport, {
  type HwpTransportRequest,
  type HwpTransportResponse,
} from '../../../modules/hwp-transport';

import { normalizeHost, normalizePort } from './trustKey';

export type NativeHttpRequest = HwpTransportRequest;
export type NativeHttpResponse = HwpTransportResponse;

/** Injectable seam: unit tests never load the native module. */
export interface TransportRuntime {
  ping?(): Promise<string>;
  request(input: NativeHttpRequest): Promise<NativeHttpResponse>;
  setAllowSelfSigned(host: string, port: number, enabled: boolean): Promise<void>;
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
};
