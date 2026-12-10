import type { TransportRuntime } from '@/core/transport/nativeTransport';

import { probeServer, type ProbeFetch } from '../api/presence';

function nativeResponse(status: number) {
  return { body: '', headers: {}, setCookieHeaders: [], status };
}

function runtimeWith(request: jest.Mock): TransportRuntime {
  return {
    request,
    async setAllowSelfSigned() {
      return undefined;
    },
  };
}

function response(status: number): Response {
  return { status } as Response;
}

describe('probeServer', () => {
  it('treats any HTTP response as reachable, including 401', async () => {
    const fetchImpl = jest
      .fn<Promise<Response>, Parameters<ProbeFetch>>()
      .mockResolvedValue(response(401));

    await expect(probeServer('https://panel.example.com', { fetchImpl })).resolves.toBe(true);
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://panel.example.com',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('treats a network or TLS failure as offline', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new Error('TLS handshake failed'));

    await expect(probeServer('https://panel.example.com', { fetchImpl })).resolves.toBe(false);
  });

  it('aborts after the timeout and reports offline', async () => {
    jest.useFakeTimers();
    const fetchImpl = jest.fn(
      (_input: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );

    const result = probeServer('https://slow.example.com', {
      fetchImpl,
      timeoutMs: 8000,
    });
    await jest.advanceTimersByTimeAsync(8000);

    await expect(result).resolves.toBe(false);
    expect(fetchImpl.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    jest.useRealTimers();
  });

  it('probes through the native transport so self-signed panels stay online', async () => {
    const request = jest.fn().mockResolvedValue(nativeResponse(401));

    await expect(
      probeServer('https://panel.example.com', { allowSelfSigned: true, runtime: runtimeWith(request) }),
    ).resolves.toBe(true);

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ allowSelfSigned: true, method: 'GET' }),
    );
  });

  it('treats a TLS failure from the native transport as offline', async () => {
    const request = jest.fn().mockRejectedValue(new Error('TLS handshake failed'));

    await expect(
      probeServer('https://panel.example.com', { allowSelfSigned: false, runtime: runtimeWith(request) }),
    ).resolves.toBe(false);
  });
});
