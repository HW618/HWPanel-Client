// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import type { ResourceSnapshot } from '../../api/types';
import type { AllPanelOverviewRow } from '../../hooks/useAllPanelOverview';
import * as allPanelHook from '../../hooks/useAllPanelOverview';
import { OverviewAllScreen } from '../OverviewAllScreen';

const mockNavigate = jest.fn();
const mockPush = jest.fn();
const mockSetActiveServerId = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useRouter: () => ({ navigate: mockNavigate, push: mockPush }),
}));

jest.mock('@/features/servers/api/serverRegistry', () => ({
  SERVERS_QUERY_KEY: ['servers', 'list'],
  listServers: jest.fn(),
}));

jest.mock('@/features/servers/hooks/useActiveServerId', () => ({
  setActiveServerId: (id: string) => mockSetActiveServerId(id),
}));

jest.mock('../../hooks/useAllPanelOverview', () => ({
  useAllPanelOverview: jest.fn(),
}));

const mockListServers = jest.requireMock('@/features/servers/api/serverRegistry')
  .listServers as jest.Mock;
const mockUseAllPanelOverview = allPanelHook.useAllPanelOverview as jest.Mock;
const t = i18n.t.bind(i18n);

function record(overrides: Partial<ServerRecord> = {}): ServerRecord {
  return {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: 'https://panel.example.com',
    id: 'alpha',
    isDefault: true,
    name: 'Alpha',
    ...overrides,
  };
}

function snapshot(overrides: Partial<ResourceSnapshot> = {}): ResourceSnapshot {
  return {
    cpuPercent: 20,
    cpuDetailedPercent: [10, 10],
    disks: [{ path: '/', percent: 10, total: 100 * 1024 ** 3, used: 10 * 1024 ** 3 }],
    io: { readBytes: 0, writeBytes: 0 },
    load: { l1: 0.1, l5: 0.1, l15: 0.1 },
    memory: {
      available: 8 * 1024 ** 3,
      cache: 0,
      percent: 50,
      shard: 0,
      total: 16 * 1024 ** 3,
      used: 8 * 1024 ** 3,
    },
    net: { recv: 0, sent: 0 },
    swap: { percent: 0, total: 0, used: 0 },
    uptimeSeconds: 100,
    ...overrides,
  };
}

function row(
  server: ServerRecord,
  options: { error?: unknown; loading?: boolean; snapshot?: ResourceSnapshot } = {},
): AllPanelOverviewRow {
  return {
    error: options.error ?? null,
    loading: options.loading ?? false,
    server,
    snapshot: options.snapshot,
  };
}

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  });

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <OverviewAllScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockListServers.mockResolvedValue([
    record(),
    record({ endpoint: 'https://beta.example.com', id: 'beta', name: 'Beta' }),
    record({ endpoint: 'https://gamma.example.com', id: 'gamma', name: 'Gamma' }),
  ]);
  mockUseAllPanelOverview.mockReturnValue({
    refresh: jest.fn(),
    rows: [
      row(record(), { snapshot: snapshot() }),
      row(record({ id: 'beta', name: 'Beta' }), {
        snapshot: snapshot({
          cpuPercent: 90,
          disks: [{ path: '/', percent: 90, total: 100 * 1024 ** 3, used: 90 * 1024 ** 3 }],
          memory: {
            available: 1024 ** 3,
            cache: 0,
            percent: 90,
            shard: 0,
            total: 10 * 1024 ** 3,
            used: 9 * 1024 ** 3,
          },
        }),
      }),
      row(record({ id: 'gamma', lastSeenAt: '2026-11-30T04:05:00.000Z', name: 'Gamma' }), {
        error: new Error('offline'),
      }),
    ],
  });
});

describe('OverviewAllScreen', () => {
  it('sorts by remaining-resource pressure and keeps offline panels last', async () => {
    renderScreen();

    await screen.findByText('Beta');
    const cards = screen.getAllByTestId(/^overview-panel-/);
    expect(cards.map((card) => card.props.testID)).toEqual([
      'overview-panel-beta',
      'overview-panel-alpha',
      'overview-panel-gamma',
    ]);

    expect(screen.getByTestId('overview-panel-alpha')).toHaveTextContent(/80%/);
    expect(screen.getByTestId('overview-panel-alpha')).toHaveTextContent(/8\.0GB/);
    expect(screen.getByTestId('overview-panel-alpha')).toHaveTextContent(/90\.0GB/);
    expect(screen.getByText(t('overview.all.offline'))).toBeOnTheScreen();
    expect(
      screen.getByText(t('overview.all.summary', { offline: 1, online: 2 })),
    ).toBeOnTheScreen();
  });

  it('filters panels by name or endpoint', async () => {
    renderScreen();
    await screen.findByText('Alpha');

    fireEvent.changeText(screen.getByTestId('overview-all-search'), 'beta');

    expect(screen.getByText('Beta')).toBeOnTheScreen();
    expect(screen.queryByText('Alpha')).toBeNull();
    expect(screen.queryByText('Gamma')).toBeNull();
  });

  it('opens a panel in single-panel mode', async () => {
    renderScreen();
    await screen.findByText('Alpha');

    fireEvent.press(screen.getByTestId('overview-panel-alpha'));

    expect(mockSetActiveServerId).toHaveBeenCalledWith('alpha');
    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: '/(tabs)/overview',
      params: { serverId: 'alpha', view: 'single' },
    });
  });
});
