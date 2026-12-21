import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';

import type { ServerRecord } from '@/core/servers/types';
import { openServerSessionForRecord } from '@/features/servers/api/session';

import * as overviewApi from '../../api/overview';
import { useAllPanelOverview } from '../useAllPanelOverview';

jest.mock('@/features/servers/api/session', () => ({
  openServerSessionForRecord: jest.fn(),
}));

jest.mock('../../api/overview', () => ({
  ...jest.requireActual('../../api/overview'),
  fetchSnapshot: jest.fn(),
}));

jest.mock('../../api/snapshotStore', () => ({
  loadStoredSnapshot: jest.fn().mockResolvedValue(null),
  saveStoredSnapshot: jest.fn().mockResolvedValue(undefined),
}));

const mockOpenForRecord = openServerSessionForRecord as jest.Mock;
const mockFetchSnapshot = overviewApi.fetchSnapshot as jest.Mock;

function record(id: string): ServerRecord {
  return {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: 'https://panel.example.com',
    id,
    isDefault: false,
    name: id,
  };
}

describe('useAllPanelOverview', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('opens sessions for every server concurrently', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    mockOpenForRecord.mockImplementation(async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 30));
      inFlight -= 1;
      return { request: jest.fn() };
    });
    mockFetchSnapshot.mockResolvedValue({
      cpuDetailedPercent: [],
      cpuPercent: 1,
      disks: [],
      io: { readBytes: 0, writeBytes: 0 },
      load: { l1: 0, l5: 0, l15: 0 },
      memory: { available: 0, cache: 0, percent: 0, shard: 0, total: 0, used: 0 },
      net: { recv: 0, sent: 0 },
      swap: { percent: 0, total: 0, used: 0 },
      uptimeSeconds: 0,
    });

    const servers = [record('srv-1'), record('srv-2'), record('srv-3')];
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    try {
      const view = renderHook(() => useAllPanelOverview(servers, true), { wrapper });
      await waitFor(() =>
        expect(view.result.current.rows.every((row) => row.snapshot != null)).toBe(true),
      );

      expect(mockOpenForRecord).toHaveBeenCalledTimes(3);
      expect(maxInFlight).toBeGreaterThan(1);
      expect(view.result.current.rows.every((row) => !row.loading)).toBe(true);
      view.unmount();
    } finally {
      client.clear();
    }
  });
});
