import { currentTimestampSeconds } from './apiKey';
import { CookieJar } from './cookieJar';
import { networkFailure, parsePanelBody, type TransportOutcome } from './envelope';
import { openLogStream } from './logStream';
import type { NativeWebSocketEvent, TransportRuntime } from './nativeTransport';
import { buildRequestHeaders, buildRequestUrl } from './requestHeaders';
import { normalizeHost, normalizePort } from './trustKey';
import type { PanelEndpoint, PanelTransport, TransportAuth, TransportRequest } from './types';

export interface CreatePanelTransportOptions extends Partial<TransportAuth> {
  /** Test seam; production uses the linked `hwp-transport` module. */
  runtime?: TransportRuntime;
  cookieJar?: CookieJar;
}

const DEFAULT_TIMEOUT_MS = 15_000;

let cachedNativeRuntime: TransportRuntime | null = null;

/**
 * Loaded lazily so pure JS tests (and web tooling) never require the native
 * module. Every production call uses the real `hwp-transport` implementation.
 */
function defaultRuntime(): TransportRuntime {
  if (cachedNativeRuntime == null) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const module = require('./nativeTransport') as { nativeTransport: TransportRuntime };
    cachedNativeRuntime = module.nativeTransport;
  }
  return cachedNativeRuntime;
}

/**
 * One transport per server instance. The trust decision is scoped to the
 * instance's `host:port`; creating a transport never relaxes global TLS.
 */
export function createPanelTransport(
  endpoint: PanelEndpoint,
  options: CreatePanelTransportOptions = {},
): PanelTransport {
  const normalized: PanelEndpoint = {
    ...endpoint,
    host: normalizeHost(endpoint.host),
    port: normalizePort(endpoint.port),
  };
  const runtime = options.runtime ?? defaultRuntime();
  const cookieJar = options.cookieJar ?? new CookieJar();
  const authMode = options.authMode ?? normalized.authMode ?? 'api-key';
  const urlHost = normalized.host.includes(':') ? `[${normalized.host}]` : normalized.host;
  const origin = `${normalized.scheme}://${urlHost}:${normalized.port}`;

  const applyTrustPolicy = async (): Promise<void> => {
    await runtime.setAllowSelfSigned(normalized.host, normalized.port, normalized.allowSelfSigned);
  };

  const send = async (request: TransportRequest) => {
    const headers = buildRequestHeaders({
      apiKey:
        authMode === 'api-key' && options.apiKey != null
          ? { apiKey: options.apiKey, timestampSeconds: currentTimestampSeconds() }
          : undefined,
      authMode,
      cookieJar,
      entrance: options.entrance ?? normalized.entrance,
      extraHeaders:
        request.body === undefined
          ? request.headers
          : { 'Content-Type': 'application/json', ...request.headers },
      method: request.method,
      path: request.path,
    });

    try {
      return await runtime.request({
        allowSelfSigned: normalized.allowSelfSigned,
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        headers,
        method: request.method,
        timeoutMs: request.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        url: buildRequestUrl(origin, request.path),
      });
    } catch (error) {
      return {
        body: '',
        errorCode: 'network',
        errorMessage: error instanceof Error ? error.message : undefined,
        headers: {},
        setCookieHeaders: [],
        status: 0,
      };
    }
  };

  const execute = async <T>(request: TransportRequest): Promise<TransportOutcome<T>> => {
    try {
      await applyTrustPolicy();
    } catch (error) {
      return networkFailure('network', error instanceof Error ? error.message : undefined);
    }
    const response = await send(request);
    cookieJar.applySetCookieHeaders(response.setCookieHeaders);

    if (response.errorCode != null && response.errorCode.length > 0) {
      return networkFailure(response.errorCode, response.errorMessage);
    }

    return parsePanelBody<T>(response.body, response.status);
  };

  return {
    endpoint: normalized,
    cookieJar,

    ping() {
      return runtime.ping?.() ?? Promise.resolve('injected');
    },

    applyTrustPolicy,

    async openWebSocket(request) {
      const openSocket = runtime.openWebSocket;
      const sendSocket = runtime.sendWebSocket;
      const closeSocket = runtime.closeWebSocket;
      const onEvent = runtime.addWebSocketListener;
      if (openSocket == null || sendSocket == null || closeSocket == null || onEvent == null) {
        throw new Error('WebSocket support is unavailable');
      }

      // Same per-connection header policy as HTTP; the handshake is a GET (no CSRF token).
      const headers = buildRequestHeaders({
        authMode,
        cookieJar,
        entrance: options.entrance ?? normalized.entrance,
        method: 'GET',
        path: request.path,
        ...(authMode === 'api-key' && options.apiKey != null
          ? { apiKey: { apiKey: options.apiKey, timestampSeconds: currentTimestampSeconds() } }
          : {}),
      });
      const url = buildRequestUrl(origin, request.path).replace(/^http/, 'ws');

      let socketId: string | null = null;
      let closed = false;
      let bufferedEvents: NativeWebSocketEvent[] = [];
      let unsubscribe = () => undefined as void;

      const dispatch = (event: NativeWebSocketEvent) => {
        if (socketId == null) {
          bufferedEvents.push(event);
          return;
        }
        if (event.id !== socketId || closed) {
          return;
        }
        if (event.type === 'message') {
          request.onMessage(event.data ?? '');
          return;
        }
        closed = true;
        unsubscribe();
        request.onClose(event.reason);
      };

      unsubscribe = onEvent(dispatch);

      try {
        // Pass per-connection `allowSelfSigned` directly without mutating the shared trust store.
        const id = await openSocket({
          allowSelfSigned: normalized.allowSelfSigned,
          headers,
          url,
        });
        socketId = id;
        const pending = bufferedEvents;
        bufferedEvents = [];
        for (const event of pending) {
          dispatch(event);
        }

        return {
          id,
          async send(message: string) {
            const sent = await sendSocket(id, message);
            if (sent === false) {
              throw new Error('WebSocket send failed');
            }
          },
          async close() {
            closed = true;
            unsubscribe();
            await closeSocket(id);
          },
        };
      } catch (error) {
        closed = true;
        unsubscribe();
        if (socketId != null) {
          await closeSocket(socketId).catch(() => undefined);
        }
        throw error;
      }
    },

    async request<T>(request: TransportRequest) {
      const outcome = await execute<T>(request);
      if (!outcome.ok && isCsrfRejection(outcome.error.message, request.method)) {
        // A stale `pcsrftoken` is refreshed once; a second failure is a real
        // session failure and must bubble to the login flow.
        return execute<T>(request);
      }
      return outcome;
    },

    async openLogStream(request) {
      const openEventStream = runtime.openEventStream;
      const closeEventStream = runtime.closeEventStream;
      const addEventStreamListener = runtime.addEventStreamListener;
      if (openEventStream == null || closeEventStream == null || addEventStreamListener == null) {
        throw new Error('SSE log stream support is unavailable');
      }

      // Same per-connection header policy as HTTP; GET request (no CSRF token).
      const headers = buildRequestHeaders({
        authMode,
        cookieJar,
        entrance: options.entrance ?? normalized.entrance,
        method: 'GET',
        path: request.path,
        ...(authMode === 'api-key' && options.apiKey != null
          ? { apiKey: { apiKey: options.apiKey, timestampSeconds: currentTimestampSeconds() } }
          : {}),
      });

      return openLogStream(buildRequestUrl(origin, request.path), {
        allowSelfSigned: normalized.allowSelfSigned,
        headers,
        signal: request.signal,
        streamClient: {
          addEventStreamListener,
          closeEventStream,
          openEventStream,
        },
      });
    },
  };
}

function isCsrfRejection(message: string, method: string): boolean {
  return (
    !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method.toUpperCase()) && /csrf/i.test(message)
  );
}
