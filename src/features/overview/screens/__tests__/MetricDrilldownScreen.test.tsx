// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createPanelError } from '@/core/errors';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as historyApi from '../../api/history';
import * as overviewApi from '../../api/overview';
import * as streamApi from '../../api/processStream';
import type { ProcessInfo } from '../../api/processStream';
import type { ResourceSnapshot } from '../../api/types';
import { MetricDrilldownScreen } from '../MetricDrilldownScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

let mockParams: Record<string, string> = { serverId: 'srv-1', tab: 'cpu' };
const mockBack = jest.fn();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: mockBack, push: mockPush, replace: jest.fn() }),
}));

jest.mock('@/features/servers/api/serverRegistry', () => ({
  getServer: jest.fn(),
}));

jest.mock('@/features/servers/api/session', () => {
  const openServerSession = jest.fn();
  return { openServerSession, openServerSessionForRecord: openServerSession };
});

jest.mock('../../api/overview', () => ({
  ...jest.requireActual('../../api/overview'),
  fetchHostSummary: jest.fn(),
  fetchSnapshot: jest.fn(),
  fetchTopProcesses: jest.fn(),
}));

jest.mock('../../api/history', () => ({
  ...jest.requireActual('../../api/history'),
  fetchHistory: jest.fn(),
  fetchMonitorSetting: jest.fn(),
}));

jest.mock('../../api/processStream', () => ({
  ...jest.requireActual('../../api/processStream'),
  openProcessStream: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchHost = overviewApi.fetchHostSummary as jest.Mock;
const mockFetchSnapshot = overviewApi.fetchSnapshot as jest.Mock;
const mockFetchSetting = historyApi.fetchMonitorSetting as jest.Mock;
const mockFetchHistory = historyApi.fetchHistory as jest.Mock;
const mockOpenStream = streamApi.openProcessStream as jest.Mock;
const t = i18n.t.bind(i18n);

function record(overrides: Partial<ServerRecord> = {}): ServerRecord {
  return {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: 'https://panel.example.com',
    id: 'srv-1',
    isDefault: true,
    name: 'Prod',
    panelVersion: 'v2.5.1',
    ...overrides,
  };
}

function snapshot(overrides: Partial<ResourceSnapshot> = {}): ResourceSnapshot {
  return {
    cpuDetailedPercent: [50, 50],
    cpuPercent: 42,
    disks: [
      { device: '/dev/sda1', path: '/', percent: 16, total: 30_000_000_000, used: 4_900_000_000 },
    ],
    io: { readBytes: 1024, writeBytes: 2048 },
    load: { l1: 0.12, l5: 0.08, l15: 0.05 },
    memory: {
      available: 3_221_225_472,
      cache: 536_870_912,
      percent: 25,
      shard: 0,
      total: 4_294_967_296,
      used: 1_073_741_824,
    },
    net: { recv: 16_309_035, sent: 23_517_294 },
    swap: { percent: 0, total: 1_073_741_824, used: 0 },
    uptimeSeconds: 9232,
    ...overrides,
  };
}

let queryClient: QueryClient;

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });
  queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } });

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <MetricDrilldownScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { serverId: 'srv-1', tab: 'cpu' };
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({ request: jest.fn() });
  mockFetchHost.mockResolvedValue({
    cpuCores: 2,
    cpuLogicalCores: 4,
    cpuModelName: 'Neoverse-N1',
    hostname: 'panel-host',
    os: 'Ubuntu 24.04.5 LTS',
  });
  mockFetchSnapshot.mockResolvedValue(snapshot());
  mockFetchSetting.mockResolvedValue({ enabled: true, intervalSeconds: 300, storeDays: 7 });
  mockFetchHistory.mockResolvedValue({
    points: [{ at: Date.parse('2026-11-30T18:15:00+08:00'), value: 42 }],
    unit: 'percent',
  });
});

afterEach(() => {
  act(() => {
    queryClient.clear();
  });
});

describe('MetricDrilldownScreen', () => {
  it('shows the CPU breakdown and 1h history for the cpu tab', async () => {
    renderScreen();

    expect(await screen.findByText('Neoverse-N1')).toBeOnTheScreen();
    expect(screen.getByText(t('metrics.cpu.cores', { core: 2, logical: 4 }))).toBeOnTheScreen();
    expect(await screen.findByText(t('metrics.trend.title'))).toBeOnTheScreen();
    expect(screen.getByText(t('metrics.trend.ranges.1h'))).toBeOnTheScreen();
    expect(await screen.findByTestId('trend-chart')).toBeOnTheScreen();
  });

  it('refetches history when the range changes', async () => {
    renderScreen();
    await screen.findByTestId('trend-chart');

    await act(async () => {
      fireEvent.press(screen.getByText(t('metrics.trend.ranges.6h')));
    });

    await waitFor(() =>
      expect(mockFetchHistory).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ range: '6h', tab: 'cpu' }),
      ),
    );
  });

  it('explains when panel monitoring history is disabled', async () => {
    mockFetchSetting.mockResolvedValue({ enabled: false });

    renderScreen();

    expect(await screen.findByText(t('metrics.history.disabledTitle'))).toBeOnTheScreen();
    expect(screen.queryByTestId('history-error')).toBeNull();
    expect(screen.queryByTestId('history-empty')).toBeNull();
    expect(screen.queryByTestId('history-loading')).toBeNull();
  });

  it('shows the empty state when monitoring is enabled but no samples exist', async () => {
    mockFetchHistory.mockResolvedValue({ points: [], unit: 'percent' });

    renderScreen();

    expect(await screen.findByTestId('history-empty')).toBeOnTheScreen();
    expect(screen.getByText(t('metrics.history.emptyTitle'))).toBeOnTheScreen();
    expect(screen.queryByTestId('history-error')).toBeNull();
    expect(screen.queryByTestId('history-disabled')).toBeNull();
  });

  it('shows loading skeletons while the initial history query is pending', async () => {
    mockFetchHistory.mockImplementation(() => new Promise(() => {}));

    renderScreen();

    expect(await screen.findByText('Neoverse-N1')).toBeOnTheScreen();
    expect(screen.getByTestId('history-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('history-error')).toBeNull();
    expect(screen.queryByTestId('history-empty')).toBeNull();
    expect(screen.queryByTestId('history-disabled')).toBeNull();
  });

  it('shows a retryable error on initial history failure while preserving live metrics', async () => {
    const failure = new PanelRequestError(createPanelError({ kind: 'timeout' }));
    mockFetchHistory.mockRejectedValueOnce(failure).mockResolvedValueOnce({
      points: [{ at: Date.parse('2026-11-30T18:15:00+08:00'), value: 42 }],
      unit: 'percent',
    });

    renderScreen();

    expect(await screen.findByTestId('history-error')).toBeOnTheScreen();
    expect(screen.getByText(t('metrics.history.errorTitle'))).toBeOnTheScreen();
    expect(screen.getByText(failure.panelError.message)).toBeOnTheScreen();
    // Live metrics card stays visible above the failed history section.
    expect(screen.getByText('Neoverse-N1')).toBeOnTheScreen();
    expect(screen.getByText(t('metrics.cpu.cores', { core: 2, logical: 4 }))).toBeOnTheScreen();
    expect(screen.queryByTestId('history-loading')).toBeNull();
    expect(screen.queryByTestId('history-empty')).toBeNull();
    expect(screen.queryByTestId('history-disabled')).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByText(t('metrics.history.retry')));
    });

    expect(await screen.findByTestId('trend-chart')).toBeOnTheScreen();
    expect(screen.queryByTestId('history-error')).toBeNull();
    expect(mockFetchHistory).toHaveBeenCalledTimes(2);
  });

  it('shows a retryable error when monitor setting fails alongside empty history and recovers on retry', async () => {
    mockFetchSetting
      .mockRejectedValueOnce(new PanelRequestError(createPanelError({ kind: 'network' })))
      .mockResolvedValueOnce({ enabled: false });
    mockFetchHistory.mockResolvedValue({ points: [], unit: 'percent' });

    renderScreen();

    expect(await screen.findByTestId('history-error')).toBeOnTheScreen();
    expect(screen.getByText('Neoverse-N1')).toBeOnTheScreen();
    expect(screen.queryByTestId('history-empty')).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByText(t('metrics.history.retry')));
    });

    expect(await screen.findByTestId('history-disabled')).toBeOnTheScreen();
    expect(screen.queryByTestId('history-error')).toBeNull();
  });

  it('lists live processes from the read-only stream', async () => {
    mockParams = { serverId: 'srv-1', tab: 'processes' };
    let handlers: streamApi.ProcessStreamHandlers | null = null;
    mockOpenStream.mockImplementation(
      async (_session: unknown, next: streamApi.ProcessStreamHandlers) => {
        handlers = next;
        return jest.fn();
      },
    );
    const rows: ProcessInfo[] = [
      { cpuPercent: 9.5, memMB: 64.2, name: 'sshd', pid: 99, user: 'root' },
    ];

    renderScreen();
    await waitFor(() => expect(mockOpenStream).toHaveBeenCalled());

    await act(async () => {
      handlers?.onRows(rows);
    });

    expect(screen.getByText('sshd')).toBeOnTheScreen();
    expect(screen.getByText(t('metrics.processes.readOnly'))).toBeOnTheScreen();
  });

  it('returns to the overview when the back button is pressed', async () => {
    renderScreen();
    await screen.findByText('Neoverse-N1');

    fireEvent.press(screen.getByLabelText(t('metrics.back')));

    expect(mockBack).toHaveBeenCalled();
  });
});
