import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { PanelSession } from '@/core/auth/PanelSession';

import * as composeApi from '../../api/compose';
import * as containersApi from '../../api/containers';
import { useContainers } from '../useContainers';

import * as serverSession from '@/features/servers/hooks/useServerSession';

jest.mock('@/features/servers/hooks/useServerSession', () => ({
  useServerSession: jest.fn(),
}));

jest.mock('../../api/containers', () => ({
  ...jest.requireActual('../../api/containers'),
  fetchContainers: jest.fn(),
  fetchContainerStatus: jest.fn(),
}));

jest.mock('../../api/compose', () => ({
  ...jest.requireActual('../../api/compose'),
  fetchComposeList: jest.fn(),
}));

const mockSession = serverSession.useServerSession as jest.Mock;
const mockList = containersApi.fetchContainers as jest.Mock;
const mockStatus = containersApi.fetchContainerStatus as jest.Mock;
const mockCompose = composeApi.fetchComposeList as jest.Mock;

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.mockReturnValue({
    server: null,
    session: {} as PanelSession,
    sessionQuery: { isSuccess: true },
  });
  mockList.mockResolvedValue([]);
  mockStatus.mockResolvedValue({ running: 0, stopped: 0, abnormal: 0 });
  mockCompose.mockResolvedValue([]);
});

describe('useContainers', () => {
  it('skips status and compose requests on the overview', async () => {
    const { result } = renderHook(
      () => useContainers('srv-1', true, { extras: false, pollMs: false }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.listQuery.isSuccess).toBe(true));

    expect(mockList).toHaveBeenCalledTimes(1);
    expect(mockStatus).not.toHaveBeenCalled();
    expect(mockCompose).not.toHaveBeenCalled();
  });

  it('keeps all three requests on the container screens', async () => {
    const { result } = renderHook(
      () => useContainers('srv-1', true, { extras: true, pollMs: false }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.composeQuery?.isSuccess).toBe(true));

    expect(mockList).toHaveBeenCalledTimes(1);
    expect(mockStatus).toHaveBeenCalledTimes(1);
    expect(mockCompose).toHaveBeenCalledTimes(1);
  });

  it('polls at the caller interval instead of a fixed 5s', async () => {
    const { result } = renderHook(
      () => useContainers('srv-1', true, { extras: false, pollMs: 60 }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.listQuery.isSuccess).toBe(true));
    await waitFor(() => expect(mockList.mock.calls.length).toBeGreaterThanOrEqual(2), {
      timeout: 2_000,
    });
    expect(mockStatus).not.toHaveBeenCalled();
    expect(mockCompose).not.toHaveBeenCalled();
  });

  it('refreshes the container screen once a minute by default', async () => {
    jest.useFakeTimers();
    try {
      const { result } = renderHook(() => useContainers('srv-1', true), { wrapper });
      await waitFor(() => expect(result.current.listQuery.isSuccess).toBe(true));
      const initial = mockList.mock.calls.length;

      await act(async () => {
        await jest.advanceTimersByTimeAsync(5_000);
      });
      expect(mockList.mock.calls.length).toBe(initial);

      await act(async () => {
        await jest.advanceTimersByTimeAsync(55_000);
      });
      expect(mockList.mock.calls.length).toBeGreaterThan(initial);
    } finally {
      jest.useRealTimers();
    }
  });
});
