import { createPanelTransport } from '@/core/transport/createPanelTransport';
import type { TransportRuntime } from '@/core/transport/nativeTransport';

import { buildPanelEndpoint } from './connection';

export type ProbeFetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface ProbeOptions {
  timeoutMs?: number;
  /** Test seam; production goes through the native transport. */
  fetchImpl?: ProbeFetch;
  /** Test seam for the native module. */
  runtime?: TransportRuntime;
  allowSelfSigned?: boolean;
  entrance?: string;
}

const DEFAULT_TIMEOUT_MS = 8000;

/**
 * Reachability probe for the servers list. Any HTTP response (even 401/404)
 * means the panel is reachable; only network/TLS failures and timeouts are
 * offline.
 *
 * The probe goes through `PanelTransport`, so a panel saved with
 * "allow self-signed" is reachable here too. Using RN's global `fetch` would
 * fail the TLS handshake and mark a working panel permanently offline.
 */
export async function probeServer(endpoint: string, options: ProbeOptions = {}): Promise<boolean> {
  if (options.fetchImpl != null) {
    return probeWithFetch(endpoint, options);
  }

  try {
    const transport = createPanelTransport(
      buildPanelEndpoint({
        allowSelfSigned: options.allowSelfSigned,
        endpoint,
        entrance: options.entrance,
      }),
      { runtime: options.runtime },
    );
    const outcome = await transport.request({
      method: 'GET',
      path: '',
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });
    // An envelope (auth/business/unknown) proves the host answered; only a
    // network-layer failure means the panel is unreachable.
    return outcome.ok || !['network', 'timeout', 'tls'].includes(outcome.error.kind);
  } catch {
    // A malformed stored endpoint is offline, not a rejected probe.
    return false;
  }
}

async function probeWithFetch(endpoint: string, options: ProbeOptions): Promise<boolean> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    await fetchImpl(endpoint, { method: 'GET', signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}
