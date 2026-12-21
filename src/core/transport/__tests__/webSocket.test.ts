import {
  API_KEY_HEADER,
  API_KEY_SIGNATURE_VERSION_HEADER,
  API_KEY_TIMESTAMP_HEADER,
} from '../apiKey';
import { createPanelTransport } from '../createPanelTransport';
import type {
  NativeWebSocketEvent,
  NativeWebSocketRequest,
  TransportRuntime,
} from '../nativeTransport';
import type { PanelEndpoint } from '../types';

jest.mock('../nativeTransport', () => ({
  nativeTransport: {},
}));

const ENDPOINT: PanelEndpoint = {
  allowSelfSigned: true,
  entrance: 'secret',
  host: 'panel.example.com',
  port: 8443,
  scheme: 'https',
};

function runtimeWithSocket(
  onOpen?: (
    input: NativeWebSocketRequest,
    id: string,
    emit: (event: NativeWebSocketEvent) => void,
  ) => void | Promise<void>,
) {
  const sockets: NativeWebSocketRequest[] = [];
  const sent: { id: string; message: string }[] = [];
  const closed: string[] = [];
  const trustWrites: { host: string; port: number; enabled: boolean }[] = [];
  const listeners = new Set<(event: NativeWebSocketEvent) => void>();
  let sequence = 0;

  const emit = (event: NativeWebSocketEvent) => {
    for (const listener of Array.from(listeners)) {
      listener(event);
    }
  };

  const runtime: TransportRuntime = {
    request: jest.fn(),
    setAllowSelfSigned: jest.fn(async (host, port, enabled) => {
      trustWrites.push({ enabled, host, port });
    }),
    openWebSocket: async (input) => {
      sockets.push(input);
      sequence += 1;
      const id = `sock-${sequence}`;
      await onOpen?.(input, id, emit);
      return id;
    },
    sendWebSocket: async (id, message) => {
      sent.push({ id, message });
      return true;
    },
    closeWebSocket: async (id) => {
      closed.push(id);
    },
    addWebSocketListener: (listener) => {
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
    sent,
    sockets,
    trustWrites,
  };
}

describe('PanelTransport.openWebSocket', () => {
  it('builds the ws url, auth headers, and per-connection allowSelfSigned without mutating shared trust store', async () => {
    const fake = runtimeWithSocket();
    const transport = createPanelTransport(ENDPOINT, {
      apiKey: 'api-key-value',
      authMode: 'api-key',
      runtime: fake.runtime,
    });

    const socket = await transport.openWebSocket({
      onClose: () => undefined,
      onMessage: () => undefined,
      path: '/process/ws',
    });

    expect(socket.id).toBe('sock-1');
    expect(fake.sockets).toHaveLength(1);
    expect(fake.sockets[0]?.url).toBe('wss://panel.example.com:8443/api/v2/process/ws');
    expect(fake.sockets[0]?.allowSelfSigned).toBe(true);
    expect(fake.sockets[0]?.headers[API_KEY_HEADER]).toBeTruthy();
    expect(fake.sockets[0]?.headers[API_KEY_TIMESTAMP_HEADER]).toBeTruthy();
    expect(fake.sockets[0]?.headers[API_KEY_SIGNATURE_VERSION_HEADER]).toBe('v1');
    expect(fake.trustWrites).toEqual([]);
  });

  it('isolates per-connection TLS policy for two transports on the same host:port', async () => {
    const fake = runtimeWithSocket();
    const relaxed = createPanelTransport(
      { ...ENDPOINT, allowSelfSigned: true },
      { runtime: fake.runtime },
    );
    const strict = createPanelTransport(
      { ...ENDPOINT, allowSelfSigned: false },
      { runtime: fake.runtime },
    );

    await relaxed.openWebSocket({
      onClose: () => undefined,
      onMessage: () => undefined,
      path: '/process/ws',
    });
    await strict.openWebSocket({
      onClose: () => undefined,
      onMessage: () => undefined,
      path: '/process/ws',
    });

    expect(fake.sockets.map((entry) => entry.allowSelfSigned)).toEqual([true, false]);
    expect(fake.trustWrites).toEqual([]);
  });

  it('builds ws:// for plain HTTP endpoints', async () => {
    const fake = runtimeWithSocket();
    const transport = createPanelTransport(
      { ...ENDPOINT, allowSelfSigned: false, port: 8080, scheme: 'http' },
      { runtime: fake.runtime },
    );

    await transport.openWebSocket({
      onClose: () => undefined,
      onMessage: () => undefined,
      path: '/process/ws',
    });

    expect(fake.sockets[0]?.url).toBe('ws://panel.example.com:8080/api/v2/process/ws');
    expect(fake.sockets[0]?.allowSelfSigned).toBe(false);
  });

  it('routes messages and close events for its own socket only', async () => {
    const fake = runtimeWithSocket();
    const transport = createPanelTransport(ENDPOINT, { runtime: fake.runtime });
    const messages: string[] = [];
    const closed: string[] = [];

    await transport.openWebSocket({
      onClose: (reason) => closed.push(reason ?? ''),
      onMessage: (text) => messages.push(text),
      path: '/process/ws',
    });

    fake.emit({ data: 'rows', id: 'sock-1', type: 'message' });
    fake.emit({ data: 'ignored', id: 'other', type: 'message' });
    fake.emit({ id: 'sock-1', reason: 'server closed', type: 'close' });

    expect(messages).toEqual(['rows']);
    expect(closed).toEqual(['server closed']);
    expect(fake.listenerCount()).toBe(0);
  });

  it('delivers early events emitted before openWebSocket resolves', async () => {
    const fake = runtimeWithSocket((_input, id, emit) => {
      emit({ data: 'early-frame', id, type: 'message' });
    });
    const transport = createPanelTransport(ENDPOINT, { runtime: fake.runtime });
    const messages: string[] = [];

    const socket = await transport.openWebSocket({
      onClose: () => undefined,
      onMessage: (text) => messages.push(text),
      path: '/process/ws',
    });

    expect(messages).toEqual(['early-frame']);
    await socket.close();
    expect(fake.listenerCount()).toBe(0);
  });

  it('cleans up listener when openWebSocket rejects', async () => {
    const fake = runtimeWithSocket(() => {
      throw new Error('Invalid WebSocket URL');
    });
    const transport = createPanelTransport(ENDPOINT, { runtime: fake.runtime });

    await expect(
      transport.openWebSocket({
        onClose: () => undefined,
        onMessage: () => undefined,
        path: '/process/ws',
      }),
    ).rejects.toThrow('Invalid WebSocket URL');
    expect(fake.listenerCount()).toBe(0);
  });

  it('sends and closes through the runtime', async () => {
    const fake = runtimeWithSocket();
    const transport = createPanelTransport(ENDPOINT, { runtime: fake.runtime });
    const socket = await transport.openWebSocket({
      onClose: () => undefined,
      onMessage: () => undefined,
      path: '/process/ws',
    });

    await socket.send('{"type":"ps"}');
    await socket.close();

    expect(fake.sent).toEqual([{ id: 'sock-1', message: '{"type":"ps"}' }]);
    expect(fake.closed).toEqual(['sock-1']);
    expect(fake.listenerCount()).toBe(0);
  });

  it('closes the native socket when replaying a buffered frame throws', async () => {
    const fake = runtimeWithSocket((_input, id, emit) => {
      emit({ data: 'early-frame', id, type: 'message' });
    });
    const transport = createPanelTransport(ENDPOINT, { runtime: fake.runtime });

    await expect(
      transport.openWebSocket({
        onClose: () => undefined,
        onMessage: () => {
          throw new Error('consumer boom');
        },
        path: '/process/ws',
      }),
    ).rejects.toThrow('consumer boom');
    expect(fake.closed).toEqual(['sock-1']);
    expect(fake.listenerCount()).toBe(0);
  });

  it('rejects send when the native side reports an unknown socket', async () => {
    const fake = runtimeWithSocket();
    fake.runtime.sendWebSocket = async () => false;
    const transport = createPanelTransport(ENDPOINT, { runtime: fake.runtime });
    const socket = await transport.openWebSocket({
      onClose: () => undefined,
      onMessage: () => undefined,
      path: '/process/ws',
    });

    await expect(socket.send('{"type":"ps"}')).rejects.toThrow('WebSocket send failed');
  });

  it('rejects when the runtime cannot open sockets', async () => {
    const transport = createPanelTransport(ENDPOINT, {
      runtime: { request: jest.fn(), setAllowSelfSigned: jest.fn() },
    });

    await expect(
      transport.openWebSocket({
        onClose: () => undefined,
        onMessage: () => undefined,
        path: '/process/ws',
      }),
    ).rejects.toThrow('WebSocket support is unavailable');
  });
});
