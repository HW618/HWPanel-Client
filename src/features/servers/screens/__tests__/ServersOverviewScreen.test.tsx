import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as registryApi from '../../api/serverRegistry';
import { getActiveServerId, setActiveServerId } from '../../hooks/useActiveServerId';
import { ServersOverviewScreen } from '../ServersOverviewScreen';

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useRouter: () => ({ navigate: jest.fn(), push: jest.fn() }),
}));

jest.mock('@/features/servers/hooks/useServerPresence', () => ({
  useServerPresence: () => ({ presence: () => ({ status: 'online' }) }),
}));

jest.mock('@/features/servers/api/serverRegistry', () => ({
  SERVERS_QUERY_KEY: ['servers', 'list'],
  clearDefaultServer: jest.fn(),
  listServers: jest.fn(),
  markServerSeen: jest.fn(),
  removeServer: jest.fn(),
  setDefaultServer: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockRemoveServer = registryApi.removeServer as jest.Mock;
const t = i18n.t.bind(i18n);

function record(overrides: Partial<ServerRecord> = {}): ServerRecord {
  return {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: 'https://panel.example.com',
    id: 'srv-1',
    isDefault: false,
    name: 'Prod',
    ...overrides,
  };
}

let queryClient: QueryClient;

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });
  queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  });

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <DangerConfirmProvider>
            <ServersOverviewScreen />
          </DangerConfirmProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

afterEach(() => {
  queryClient.clear();
});

beforeEach(() => {
  jest.clearAllMocks();
  mockListServers.mockResolvedValue([]);
  mockRemoveServer.mockResolvedValue(undefined);
});

describe('ServersOverviewScreen', () => {
  it('shows the empty state and its add action', async () => {
    renderScreen();

    expect(await screen.findByText(t('servers.empty.title'))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('servers.empty.action'))).toBeOnTheScreen();
  });

  it('renders saved servers and filters them by the search field', async () => {
    mockListServers.mockResolvedValue([
      record(),
      record({ endpoint: 'https://10.0.0.2:8443', id: 'srv-2', name: 'Lab' }),
    ]);
    renderScreen();

    expect(await screen.findByText('Prod')).toBeOnTheScreen();
    expect(screen.getByText('Lab')).toBeOnTheScreen();

    fireEvent.changeText(screen.getByLabelText(t('servers.searchPlaceholder')), 'lab');

    expect(screen.queryByText('Prod')).toBeNull();
    expect(screen.getByText('Lab')).toBeOnTheScreen();
  });

  it('removes a server after the danger confirmation', async () => {
    mockListServers.mockResolvedValue([record()]);
    renderScreen();

    await screen.findByText('Prod');
    fireEvent.press(screen.getByLabelText(t('servers.card.menu')));
    fireEvent.press(screen.getByLabelText(t('servers.menu.delete')));

    expect(screen.getByText(t('servers.delete.title'))).toBeOnTheScreen();
    await act(async () => {
      fireEvent.press(screen.getByLabelText(t('servers.delete.confirm')));
    });

    expect(mockRemoveServer).toHaveBeenCalledWith('srv-1');
    expect(await screen.findByText(t('servers.toast.deleted'))).toBeOnTheScreen();
  });

  it('moves the active panel to another server after deleting it', async () => {
    setActiveServerId('srv-1');
    mockListServers.mockResolvedValue([
      record({ isDefault: true }),
      record({ endpoint: 'https://10.0.0.2:8443', id: 'srv-2', name: 'Lab' }),
    ]);
    renderScreen();

    await screen.findByText('Prod');
    fireEvent.press(screen.getAllByLabelText(t('servers.card.menu'))[0]!);
    fireEvent.press(screen.getByLabelText(t('servers.menu.delete')));
    await act(async () => {
      fireEvent.press(screen.getByLabelText(t('servers.delete.confirm')));
    });

    expect(await screen.findByText(t('servers.toast.deleted'))).toBeOnTheScreen();
    expect(getActiveServerId()).toBe('srv-2');
  });
});
