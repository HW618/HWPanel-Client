// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import { DEFAULT_NAV_TABS } from '@/core/navigation/featurePages';
import { useLayoutPreferencesStore } from '@/core/preferences/layoutPreferences';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as overviewApi from '../../api/overview';
import type { ResourceSnapshot } from '../../api/types';
import { OverviewScreen } from '../OverviewScreen';
import * as containerApi from '@/features/containers/api/containers';
import * as cronApi from '@/features/cron/api/cron';
import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';
import * as websiteFeatureApi from '@/features/websites/api/websites';

const mockNavigate = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ serverId: 'srv-1' }),
  useRouter: () => ({ navigate: mockNavigate, push: mockPush, replace: mockReplace }),
}));

jest.mock('@/features/servers/api/serverRegistry', () => ({
  SERVERS_QUERY_KEY: ['servers', 'list'],
  getServer: jest.fn(),
  listServers: jest.fn(),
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

jest.mock('@/features/containers/api/containers', () => ({
  ...jest.requireActual('@/features/containers/api/containers'),
  fetchContainers: jest.fn(),
  fetchContainerStatus: jest.fn(),
}));

jest.mock('@/features/cron/api/cron', () => ({
  ...jest.requireActual('@/features/cron/api/cron'),
  fetchCronRecords: jest.fn(),
  fetchCronTasks: jest.fn(),
}));

jest.mock('@/features/websites/api/websites', () => ({
  ...jest.requireActual('@/features/websites/api/websites'),
  fetchWebsites: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockListServers = registryApi.listServers as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchHost = overviewApi.fetchHostSummary as jest.Mock;
const mockFetchSnapshot = overviewApi.fetchSnapshot as jest.Mock;
const mockFetchProcesses = overviewApi.fetchTopProcesses as jest.Mock;
const mockFetchContainers = containerApi.fetchContainers as jest.Mock;
const mockFetchCronTasks = cronApi.fetchCronTasks as jest.Mock;
const mockFetchWebsites = websiteFeatureApi.fetchWebsites as jest.Mock;
const t = i18n.t.bind(i18n);

function layoutEvent(layout: { height?: number; y?: number }) {
  return {
    nativeEvent: { layout: { height: 0, width: 0, x: 0, y: 0, ...layout } },
  };
}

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
    cpuPercent: 42,
    disks: [{ path: '/', total: 30_467_424_256, used: 4_979_855_360, percent: 16.3448 }],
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
    cpuDetailedPercent: [50, 50],
    net: { sent: 23_517_294, recv: 16_309_035 },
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
          <OverviewScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useLayoutPreferencesStore.setState({ navTabs: [...DEFAULT_NAV_TABS] });
  mockGetServer.mockResolvedValue(record());
  mockListServers.mockResolvedValue([]);
  mockOpenSession.mockResolvedValue({ request: jest.fn() });
  mockFetchHost.mockResolvedValue({
    cpuCores: 2,
    cpuLogicalCores: 4,
    cpuModelName: 'Neoverse-N1',
    hostname: 'panel-host',
    os: 'Ubuntu 24.04.5 LTS',
  });
  mockFetchSnapshot.mockResolvedValue(snapshot());
  mockFetchProcesses.mockResolvedValue([
    { cpuPercent: 12.5, memMB: 48.1, name: 'agent', pid: 2334, user: 'root' },
  ]);
  mockFetchContainers.mockResolvedValue([]);
  mockFetchCronTasks.mockResolvedValue([]);
  mockFetchWebsites.mockResolvedValue([]);
});

afterEach(() => {
  act(() => {
    queryClient.clear();
  });
});

describe('OverviewScreen', () => {
  it('renders the host strip, resource card, traffic cards and process list', async () => {
    renderScreen();

    expect(await screen.findByText('panel-host')).toBeOnTheScreen();
    expect(screen.getByText('Prod')).toBeOnTheScreen();
    expect(screen.getByTestId('ring-cpu-value')).toHaveTextContent('58%');
    expect(screen.getByTestId('ring-memory-value')).toHaveTextContent('3.0GB');
    expect(screen.getByTestId('ring-disk-value')).toHaveTextContent('23.7GB');
    expect(screen.getByText(t('overview.network.title'))).toBeOnTheScreen();
    expect(screen.getByText(t('overview.diskIo.title'))).toBeOnTheScreen();
    expect(screen.getByText('agent')).toBeOnTheScreen();
    expect(screen.getByText(t('overview.live.interval', { seconds: 5 }))).toBeOnTheScreen();
  });

  it('defers the alerts queries until the card is near the viewport', async () => {
    renderScreen();
    await screen.findByText('panel-host');

    expect(mockFetchWebsites).not.toHaveBeenCalled();
    expect(mockFetchContainers).not.toHaveBeenCalled();
    expect(mockFetchCronTasks).not.toHaveBeenCalled();

    fireEvent(screen.getByTestId('overview-scroll'), 'layout', layoutEvent({ height: 800 }));
    fireEvent(screen.getByTestId('overview-alerts-section'), 'layout', layoutEvent({ y: 2000 }));
    expect(mockFetchWebsites).not.toHaveBeenCalled();

    fireEvent(screen.getByTestId('overview-scroll'), 'scroll', {
      nativeEvent: { contentOffset: { x: 0, y: 1400 } },
    });

    await waitFor(() => expect(mockFetchWebsites).toHaveBeenCalled());
    expect(mockFetchContainers).toHaveBeenCalled();
    expect(mockFetchCronTasks).toHaveBeenCalled();
  });

  it('shows the offline card and retries the snapshot', async () => {
    mockFetchSnapshot.mockRejectedValueOnce(
      new overviewApi.PanelRequestError({
        kind: 'network',
        message: 'network down',
        retryable: true,
      }),
    );

    renderScreen();

    expect(await screen.findByText(t('overview.offline.title'))).toBeOnTheScreen();
    const calls = mockFetchSnapshot.mock.calls.length;

    fireEvent.press(screen.getByText(t('overview.offline.retry')));
    await waitFor(() => expect(mockFetchSnapshot.mock.calls.length).toBeGreaterThan(calls));
  });

  it('opens the switch sheet and navigates to the chosen server', async () => {
    renderScreen();
    await screen.findByText('panel-host');

    fireEvent.press(screen.getByText('Prod'));
    fireEvent.press(await screen.findByText(t('overview.switch.viewAll')));

    expect(mockPush).toHaveBeenCalledWith('/servers');
  });

  it('reloads the process list when the sort switches to memory', async () => {
    renderScreen();
    await screen.findByText('agent');

    fireEvent.press(screen.getByText(t('overview.process.sortMemory')));

    await waitFor(() =>
      expect(mockFetchProcesses).toHaveBeenCalledWith(expect.anything(), 'memory'),
    );
  });

  it('drills into the matching metric tab from the gauges and cards', async () => {
    renderScreen();
    await screen.findByText('agent');

    fireEvent.press(screen.getByTestId('ring-cpu'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/overview/metrics/[tab]',
      params: { serverId: 'srv-1', tab: 'cpu' },
    });

    fireEvent.press(screen.getByText(t('overview.network.title')));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/(tabs)/overview/metrics/[tab]',
      params: { serverId: 'srv-1', tab: 'network' },
    });

    fireEvent.press(screen.getByText(t('overview.diskIo.title')));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/(tabs)/overview/metrics/[tab]',
      params: { serverId: 'srv-1', tab: 'disk' },
    });

    fireEvent.press(screen.getByText(t('overview.process.viewAll')));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/(tabs)/overview/metrics/[tab]',
      params: { serverId: 'srv-1', tab: 'processes' },
    });
  });

  it('keeps the all-features entry on the overview and opens it', async () => {
    renderScreen();
    await screen.findByText('agent');

    expect(screen.queryByTestId('overview-acceptance-hint')).toBeNull();

    fireEvent.press(screen.getByTestId('overview-all-features-row'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/features',
      params: { serverId: 'srv-1' },
    });
  });

  it('shows the acceptance hint when only overview and settings stay in the tab bar', async () => {
    useLayoutPreferencesStore.setState({ navTabs: [] });

    renderScreen();

    expect(await screen.findByTestId('overview-acceptance-hint')).toHaveTextContent(
      new RegExp(t('overview.acceptanceHint')),
    );
    expect(screen.getByTestId('overview-all-features-row')).toBeOnTheScreen();
  });

  it('handles a deleted server', async () => {
    mockGetServer.mockResolvedValue(null);

    renderScreen();

    expect(await screen.findByText(t('overview.missing.title'))).toBeOnTheScreen();
    fireEvent.press(screen.getByText(t('overview.missing.action')));
    expect(mockReplace).toHaveBeenCalledWith('/servers');
  });
});
