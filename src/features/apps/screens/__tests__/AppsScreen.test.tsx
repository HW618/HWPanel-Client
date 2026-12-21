// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as appsApi from '../../api/apps';
import type { CatalogApp, InstalledApp } from '../../api/types';
import { AppsScreen } from '../AppsScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockNavigate = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: { mode?: string; serverId?: string } = { serverId: 'srv-1' };
const mockParamListeners = new Set<() => void>();

function updateMockParams(next: { mode?: string; serverId?: string }) {
  mockParams = { ...mockParams, ...next };
  mockParamListeners.forEach((listener) => listener());
}

const mockSetParams = jest.fn((next: { mode?: string; serverId?: string }) => {
  updateMockParams(next);
});

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: () => {},
    useLocalSearchParams: () =>
      React.useSyncExternalStore(
        (listener: () => void) => {
          mockParamListeners.add(listener);
          return () => {
            mockParamListeners.delete(listener);
          };
        },
        () => mockParams,
      ),
    useRouter: () => ({
      back: jest.fn(),
      navigate: mockNavigate,
      push: mockPush,
      replace: mockReplace,
      setParams: mockSetParams,
    }),
  };
});

jest.mock('@/features/servers/api/serverRegistry', () => ({
  SERVERS_QUERY_KEY: ['servers', 'list'],
  getServer: jest.fn(),
  listServers: jest.fn(),
}));

jest.mock('@/features/servers/api/session', () => {
  const openServerSession = jest.fn();
  return { openServerSession, openServerSessionForRecord: openServerSession };
});

jest.mock('../../api/apps', () => ({
  ...jest.requireActual('../../api/apps'),
  fetchAppTags: jest.fn(),
  fetchCatalog: jest.fn(),
  fetchInstalledApps: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchTags = appsApi.fetchAppTags as jest.Mock;
const mockFetchCatalog = appsApi.fetchCatalog as jest.Mock;
const mockFetchInstalled = appsApi.fetchInstalledApps as jest.Mock;
const t = i18n.t.bind(i18n);

function record(): ServerRecord {
  return {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: 'https://panel.example.com',
    id: 'srv-1',
    isDefault: true,
    name: 'Test',
    panelVersion: 'v2.5.1',
  };
}

function catalogApp(overrides: Partial<CatalogApp> = {}): CatalogApp {
  return {
    description: 'Open source web server',
    icon: '',
    id: 23,
    installed: false,
    key: 'openresty',
    name: 'OpenResty',
    type: 'website',
    ...overrides,
  };
}

function installedApp(overrides: Partial<InstalledApp> = {}): InstalledApp {
  return {
    appKey: 'openresty',
    appName: 'OpenResty',
    canUpdate: false,
    container: '1Panel-openresty-demo',
    createdAt: '2026-11-30 10:00:00',
    httpPort: 8080,
    icon: '',
    id: 7,
    name: 'openresty-demo',
    path: '/opt/1panel/apps/openresty/openresty-demo',
    status: 'Running',
    version: '1.25.3',
    ...overrides,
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
          <DangerConfirmProvider>
            <AppsScreen />
          </DangerConfirmProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { serverId: 'srv-1' };
  mockListServers.mockResolvedValue([record()]);
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({});
  mockFetchTags.mockResolvedValue([
    { key: 'Website', label: '建站' },
    { key: 'Database', label: '数据库' },
  ]);
  mockFetchCatalog.mockResolvedValue([catalogApp()]);
  mockFetchInstalled.mockResolvedValue([installedApp()]);
});

describe('AppsScreen', () => {
  it('renders store categories and catalog cards', async () => {
    renderScreen();

    expect(await screen.findByText('OpenResty')).toBeOnTheScreen();
    expect(screen.getByText('建站')).toBeOnTheScreen();
    expect(screen.getByText(t('apps.tags.all'))).toBeOnTheScreen();
    expect(mockFetchCatalog).toHaveBeenCalledWith(expect.anything(), { name: '', tags: [] });
  });

  it('filters the catalog by tag on the server side', async () => {
    renderScreen();
    await screen.findByText('OpenResty');

    fireEvent.press(screen.getByTestId('apps-tags-Database'));

    await waitFor(() =>
      expect(mockFetchCatalog).toHaveBeenLastCalledWith(expect.anything(), {
        name: '',
        tags: ['Database'],
      }),
    );
  });

  it('submits the search keyword', async () => {
    renderScreen();
    await screen.findByText('OpenResty');

    fireEvent.changeText(screen.getByTestId('apps-search'), '  redis ');
    fireEvent(screen.getByTestId('apps-search'), 'submitEditing');

    await waitFor(() =>
      expect(mockFetchCatalog).toHaveBeenLastCalledWith(expect.anything(), {
        name: 'redis',
        tags: [],
      }),
    );
  });

  it('opens the catalog detail route', async () => {
    renderScreen();
    await screen.findByText('OpenResty');

    fireEvent.press(screen.getByTestId('app-card-openresty'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/apps/catalog/[appId]',
      params: {
        appId: '23',
        description: 'Open source web server',
        key: 'openresty',
        name: 'OpenResty',
        serverId: 'srv-1',
      },
    });
  });

  it('switches to installed apps and filters upgradable ones', async () => {
    mockFetchInstalled.mockResolvedValue([
      installedApp(),
      installedApp({ canUpdate: true, id: 8, name: 'redis-demo', version: '7.2.5' }),
    ]);
    renderScreen();
    await screen.findByText('OpenResty');

    fireEvent.press(screen.getByText(t('apps.tabs.installedWithCount', { count: 2 })));

    expect(await screen.findByText('redis-demo')).toBeOnTheScreen();
    expect(screen.getByText('openresty-demo')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('apps-installed-filter-upgradable'));

    expect(screen.getByText('redis-demo')).toBeOnTheScreen();
    expect(screen.queryByText('openresty-demo')).toBeNull();
  });

  it('opens the installed detail route', async () => {
    renderScreen();
    await screen.findByText('OpenResty');

    fireEvent.press(screen.getByText(t('apps.tabs.installedWithCount', { count: 1 })));
    await screen.findByTestId('installed-card-7');
    fireEvent.press(screen.getByTestId('installed-card-7'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/apps/installed/[id]',
      params: { id: '7', serverId: 'srv-1' },
    });
  });

  it('shows the store empty state', async () => {
    mockFetchCatalog.mockResolvedValue([]);
    renderScreen();

    expect(await screen.findByTestId('apps-store-empty')).toBeOnTheScreen();
  });

  it('marks installed catalog entries', async () => {
    mockFetchCatalog.mockResolvedValue([catalogApp({ installed: true })]);
    renderScreen();

    await screen.findByText('OpenResty');
    expect(
      within(screen.getByTestId('app-card-openresty')).getByText(t('apps.store.installed')),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('app-card-action-openresty')).toHaveTextContent(
      t('apps.store.manage'),
    );

    fireEvent.press(screen.getByTestId('app-card-action-openresty'));

    expect(await screen.findByTestId('installed-card-7')).toBeOnTheScreen();
  });

  it('switches back to installed when navigation refreshes the mode param', async () => {
    renderScreen();
    await screen.findByText('OpenResty');

    fireEvent.press(screen.getByText(t('apps.tabs.installedWithCount', { count: 1 })));
    await screen.findByTestId('installed-card-7');

    fireEvent.press(screen.getByText(t('apps.tabs.store')));
    await screen.findByText('OpenResty');

    act(() => {
      updateMockParams({ mode: 'installed', serverId: 'srv-1' });
    });

    expect(await screen.findByTestId('installed-card-7')).toBeOnTheScreen();
  });
});
