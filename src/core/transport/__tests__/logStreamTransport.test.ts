import {
  API_KEY_HEADER,
  API_KEY_SIGNATURE_VERSION_HEADER,
  API_KEY_TIMESTAMP_HEADER,
} from '../apiKey';
import { CookieJar } from '../cookieJar';
import { createPanelTransport } from '../createPanelTransport';
import type {
  NativeEventStreamEvent,
  NativeEventStreamRequest,
  TransportRuntime,
} from '../nativeTransport';
import type { PanelEndpoint } from '../types';

jest.mock('../nativeTransport', () => ({
  nativeTransport: {},
}));

const b64 = (value: string) => Buffer.from(value, 'utf8').toString('base64');

const ENDPOINT: PanelEndpoint = {
  allowSelfSigned: false,
  host: 'panel.example.com',
  port: 8443,
  scheme: 'https',
};

function runtimeWithSse(
  onOpen?: (
    input: NativeEventStreamRequest,
    id: string,
    emit: (event: NativeEventStreamEvent) => void,
  ) => void | Promise<void>,
) {
  const streams: NativeEventStreamRequest[] = [];
  const closed: string[] = [];
  const trustWrites: { host: string; port: number; enabled: boolean }[] = [];
  const listeners = new Set<(event: NativeEventStreamEvent) => void>();
  let sequence = 0;

  const emit = (event: NativeEventStreamEvent) => {
    for (const listener of Array.from(listeners)) {
      listener(event);
    }
  };

  const runtime: TransportRuntime = {
    request: jest.fn(),
    setAllowSelfSigned: jest.fn(async (host, port, enabled) => {
      trustWrites.push({ enabled, host, port });
    }),
    openEventStream: async (input) => {
      streams.push(input);
      sequence += 1;
      const id = `stream-${sequence}`;
      await onOpen?.(input, id, emit);
      return id;
    },
    closeEventStream: async (id) => {
      closed.push(id);
    },
    addEventStreamListener: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  return {
    closed,
    emit,
    listenerCount: () => listeners.size,
    runtime,
    streams,
    trustWrites,
  };
}

describe('PanelTransport.openLogStream', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn(() => {
      throw new Error('global fetch must not be used by PanelTransport.openLogStream');
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.resetAllMocks();
  });

  it('streams via native SSE with API-Key headers, Accept header, and per-connection TLS policy without mutating global trust store', async () => {
    const fake = runtimeWithSse((_input, id, emit) => {
      queueMicrotask(() => {
        emit({ contentType: 'text/event-stream; charset=utf-8', id, status: 200, type: 'open' });
        emit({ data: `data: ${b64('line 1')}\n\n`, id, type: 'chunk' });
        emit({ data: `data: ${b64('line 2')}\n\n`, id, type: 'chunk' });
        emit({ id, type: 'close' });
      });
    });

    const transport = createPanelTransport(
      { ...ENDPOINT, allowSelfSigned: true },
      {
        apiKey: 'api-key-value',
        authMode: 'api-key',
        runtime: fake.runtime,
      },
    );
    const controller = new AbortController();

    const stream = await transport.openLogStream({
      path: '/containers/search/log?container=web&tail=200&follow=false',
      signal: controller.signal,
    });

    const lines: string[] = [];
    for await (const line of stream) {
      lines.push(line);
    }

    expect(global.fetch).not.toHaveBeenCalled();
    expect(lines).toEqual(['line 1', 'line 2']);
    expect(fake.streams).toHaveLength(1);
    const sent = fake.streams[0]!;
    expect(sent.url).toBe(
      'https://panel.example.com:8443/api/v2/containers/search/log?container=web&tail=200&follow=false',
    );
    expect(sent.allowSelfSigned).toBe(true);
    expect(sent.headers.Accept).toBe('text/event-stream');
    expect(sent.headers[API_KEY_HEADER]).toBeTruthy();
    expect(sent.headers[API_KEY_TIMESTAMP_HEADER]).toBeTruthy();
    expect(sent.headers[API_KEY_SIGNATURE_VERSION_HEADER]).toBe('v1');
    expect(fake.trustWrites).toEqual([]);
    expect(fake.listenerCount()).toBe(0);
  });

  it('reuses per-connection session cookies in password mode and isolates allowSelfSigned across transports', async () => {
    const fake = runtimeWithSse((_input, id, emit) => {
      queueMicrotask(() => {
        emit({ contentType: 'text/event-stream', id, status: 200, type: 'open' });
        emit({ id, type: 'close' });
      });
    });

    const jar = new CookieJar();
    jar.applySetCookieHeaders(['psession=secret-cookie; Path=/']);
    const strictTransport = createPanelTransport(
      { ...ENDPOINT, allowSelfSigned: false },
      { authMode: 'password', cookieJar: jar, runtime: fake.runtime },
    );
    const relaxedTransport = createPanelTransport(
      { ...ENDPOINT, allowSelfSigned: true },
      { authMode: 'api-key', apiKey: 'key-2', runtime: fake.runtime },
    );

    const s1 = await strictTransport.openLogStream({
      path: '/containers/search/log?container=web',
      signal: new AbortController().signal,
    });
    expect(await s1.next()).toEqual({ done: true, value: undefined });

    const s2 = await relaxedTransport.openLogStream({
      path: '/containers/search/log?container=web',
      signal: new AbortController().signal,
    });
    expect(await s2.next()).toEqual({ done: true, value: undefined });

    expect(fake.streams[0]?.allowSelfSigned).toBe(false);
    expect(fake.streams[0]?.headers.Cookie).toBe('psession=secret-cookie');
    expect(fake.streams[1]?.allowSelfSigned).toBe(true);
    expect(fake.streams[1]?.headers.Cookie).toBeUndefined();
    expect(fake.trustWrites).toEqual([]);
  });

  it('propagates native TLS/status/content-type errors and aborts cleanly', async () => {
    const controller = new AbortController();
    const fake = runtimeWithSse((_input, id, emit) => {
      queueMicrotask(() => {
        emit({ contentType: 'text/event-stream', id, status: 200, type: 'open' });
        emit({ data: `data: ${b64('live')}\n\n`, id, type: 'chunk' });
      });
    });

    const transport = createPanelTransport(ENDPOINT, {
      apiKey: 'api-key-value',
      authMode: 'api-key',
      runtime: fake.runtime,
    });
    const stream = await transport.openLogStream({
      path: '/containers/search/log?container=web&follow=true',
      signal: controller.signal,
    });

    await expect(stream.next()).resolves.toEqual({ done: false, value: 'live' });
    const waiting = stream.next();
    controller.abort();
    await expect(waiting).resolves.toEqual({ done: true, value: undefined });
    expect(fake.closed).toEqual(['stream-1']);
    expect(fake.listenerCount()).toBe(0);
  });

  it('rejects explicitly when runtime lacks native SSE support', async () => {
    const transport = createPanelTransport(ENDPOINT, {
      runtime: { request: jest.fn(), setAllowSelfSigned: jest.fn() },
    });

    await expect(
      transport.openLogStream({
        path: '/containers/search/log?container=web',
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow('SSE log stream support is unavailable');
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
