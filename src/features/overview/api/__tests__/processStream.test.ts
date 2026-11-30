import type { PanelSession } from '@/core/auth/PanelSession';
import type { OpenWebSocketRequest, PanelSocket } from '@/core/transport/types';

import { openProcessStream, parseProcessStream } from '../processStream';

const payload = JSON.stringify([
  {
    PID: 2334,
    name: '1panel-agent',
    username: 'root',
    status: 'sleep',
    cpuValue: 0.0968,
    rssValue: 50_413_568,
    cmdLine: '/usr/bin/1panel-agent',
  },
  { PID: 900, name: 'nginx', username: 'www', status: 'run', cpuValue: 3, rssValue: 10_485_760 },
  { name: 'no-pid' },
]);

describe('parseProcessStream', () => {
  it('maps PsProcessData rows', () => {
    expect(parseProcessStream(payload)).toEqual([
      {
        pid: 2334,
        name: '1panel-agent',
        user: 'root',
        status: 'sleep',
        cpuPercent: 0.0968,
        memMB: 48.1,
      },
      { pid: 900, name: 'nginx', user: 'www', status: 'run', cpuPercent: 3, memMB: 10 },
    ]);
  });

  it('returns an empty list for malformed frames', () => {
    expect(parseProcessStream('not json')).toEqual([]);
    expect(parseProcessStream('{}')).toEqual([]);
  });
});

describe('openProcessStream', () => {
  function fakeSession() {
    let opened: OpenWebSocketRequest | null = null;
    const socket: PanelSocket = {
      id: 'proc-1',
      send: jest.fn().mockResolvedValue(undefined),
      close: jest.fn().mockResolvedValue(undefined),
    };
    const session = {
      openWebSocket: jest.fn(async (request: OpenWebSocketRequest) => {
        opened = request;
        return socket;
      }),
    } as unknown as PanelSession;
    return { opened: () => opened, session, socket };
  }

  it('opens /process/ws, asks for the ps list and forwards rows', async () => {
    const fake = fakeSession();
    const onRows = jest.fn();
    const onClose = jest.fn();

    const close = await openProcessStream(fake.session, { onClose, onRows });
    const request = fake.opened();
    request?.onMessage(payload);

    expect(request?.path).toBe('/process/ws');
    expect(fake.socket.send).toHaveBeenCalledWith(JSON.stringify({ type: 'ps' }));
    expect(onRows).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ pid: 2334 })]),
    );

    await close();
    expect(fake.socket.close).toHaveBeenCalled();
    expect(request).not.toBeNull();
  });

  it('forwards close reasons', async () => {
    const fake = fakeSession();
    const onClose = jest.fn();

    await openProcessStream(fake.session, { onClose, onRows: () => undefined });
    fake.opened()?.onClose('socket closed');

    expect(onClose).toHaveBeenCalledWith('socket closed');
  });
});
