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

function runtimeWithSocket() {
  const sockets: NativeWebSocketRequest[] = [];
  const sent: { id: string; message: string }[] = [];
  const closed: string[] = [];
  let emit: (event: NativeWebSocketEvent) => void = () => undefined;

  const runtime: TransportRuntime = {
    request: jest.fn(),
    setAllowSelfSigned: jest.fn(),
    openWebSocket: async (input) => {
      sockets.push(input);
      return 'sock-1';
    },
    sendWebSocket: async (id, message) => {
      sent.push({ id, message });
    },
    closeWebSocket: async (id) => {
      closed.push(id);
    },
    addWebSocketListener: (listener) => {
      emit = listener;
      return () => {
        emit = () => undefined;
      };
    },
  };

  return {
    closed,
    emit: (event: NativeWebSocketEvent) => emit(event),
    runtime,
    sent,
    sockets,
  };
}

describe('PanelTransport.openWebSocket', () => {
  it('builds the ws url and auth headers', async () => {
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
    expect(fake.sockets[0]?.headers[API_KEY_HEADER]).toBeTruthy();
    expect(fake.sockets[0]?.headers[API_KEY_TIMESTAMP_HEADER]).toBeTruthy();
    expect(fake.sockets[0]?.headers[API_KEY_SIGNATURE_VERSION_HEADER]).toBe('v1');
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
