import { probeServer } from '../presence';

type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

function response(status: number): Response {
  return { status } as Response;
}

describe('probeServer', () => {
  it('treats any HTTP response as reachable, including 401', async () => {
    const fetchImpl = jest.fn<Promise<Response>, Parameters<FetchImpl>>().mockResolvedValue(response(401));

    await expect(
      probeServer('https://panel.example.com', { fetchImpl: fetchImpl as unknown as FetchImpl }),
    ).resolves.toBe(true);
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://panel.example.com',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('treats a network or TLS failure as offline', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new Error('TLS handshake failed'));

    await expect(
      probeServer('https://panel.example.com', { fetchImpl: fetchImpl as unknown as FetchImpl }),
    ).resolves.toBe(false);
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
      fetchImpl: fetchImpl as unknown as FetchImpl,
      timeoutMs: 8000,
    });
    await jest.advanceTimersByTimeAsync(8000);

    await expect(result).resolves.toBe(false);
    expect(fetchImpl.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    jest.useRealTimers();
  });
});
