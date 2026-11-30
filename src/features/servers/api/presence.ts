export type ProbeFetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface ProbeOptions {
  timeoutMs?: number;
  fetchImpl?: ProbeFetch;
}

const DEFAULT_TIMEOUT_MS = 8000;

/**
 * Reachability probe for the servers list. Any HTTP response (even 401/404)
 * means the panel is reachable; only network/TLS failures and timeouts are
 * offline. Authentication and TLS trust are owned by T05's PanelTransport.
 */
export async function probeServer(endpoint: string, options: ProbeOptions = {}): Promise<boolean> {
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
