// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import { usePollingStore } from '@/core/preferences/preferences';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as websiteApi from '@/features/websites/api/websites';
import type { WebsiteSummary } from '@/features/websites/api/types';
import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

import { MoreScreen } from '../MoreScreen';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ serverId: 'srv-1' }),
  useRouter: () => ({ back: jest.fn(), push: mockPush, replace: jest.fn() }),
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.0.0' } },
}));

jest.mock('@/features/servers/api/serverRegistry', () => ({
  SERVERS_QUERY_KEY: ['servers', 'list'],
  getServer: jest.fn(),
  listServers: jest.fn(),
}));

jest.mock('@/features/servers/api/session', () => ({
  openServerSession: jest.fn(),
}));

jest.mock('@/features/websites/api/websites', () => ({
  ...jest.requireActual('@/features/websites/api/websites'),
  fetchWebsites: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchWebsites = websiteApi.fetchWebsites as jest.Mock;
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

function site(overrides: Partial<WebsiteSummary> = {}): WebsiteSummary {
  return {
    alias: '',
    appName: '',
    id: 4,
    primaryDomain: 'blog.example.com',
    remark: '',
    runtimeName: '',
    runtimeType: '',
    sitePath: '/opt/1panel/www/sites/blog',
    sslDaysLeft: null,
    sslExpireDate: '',
    status: 'Running',
    type: 'static',
    ...overrides,
  };
}

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });
  usePollingStore.setState({ hydrated: true, interval: 5000 });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  });

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <MoreScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockListServers.mockResolvedValue([record()]);
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({});
  mockFetchWebsites.mockResolvedValue([
    site({ sslDaysLeft: 12, sslExpireDate: '2026-12-12T00:00:00.000Z' }),
    site({ id: 5, primaryDomain: 'shop.example.com', sslDaysLeft: 200 }),
  ]);
});

describe('MoreScreen', () => {
  it('shows the current panel and website counts', async () => {
    renderScreen();

    expect(await screen.findByText('Test')).toBeOnTheScreen();
    expect(screen.getByText('https://panel.example.com')).toBeOnTheScreen();
    expect(screen.getByText(t('more.profile.version', { version: 'v2.5.1' }))).toBeOnTheScreen();
    expect(screen.getByText(t('more.profile.online'))).toBeOnTheScreen();
    await waitFor(() =>
      expect(
        screen.getByText(t('more.entry.websitesBadge', { count: 2, warnings: 1 })),
      ).toBeOnTheScreen(),
    );
  });

  it('opens the websites list with the current server', async () => {
    renderScreen();
    await screen.findByText('Test');

    fireEvent.press(screen.getByTestId('more-entry-websites'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/more/websites',
      params: { serverId: 'srv-1' },
    });
  });

  it('changes the appearance mode from the sheet', async () => {
    renderScreen();
    await screen.findByText('Test');

    expect(screen.getByText(t('more.theme.current.light'))).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('more-setting-theme'));
    fireEvent.press(screen.getByTestId('more-theme-option-dark'));

    expect(useThemeStore.getState().mode).toBe('dark');
    expect(screen.getByText(t('more.theme.current.dark'))).toBeOnTheScreen();
  });

  it('changes the polling interval from the sheet', async () => {
    renderScreen();
    await screen.findByText('Test');

    expect(screen.getByText(t('more.polling.current.5000'))).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('more-setting-polling'));
    fireEvent.press(screen.getByTestId('more-polling-option-10000'));

    expect(usePollingStore.getState().interval).toBe(10000);
    expect(screen.getByText(t('more.polling.current.10000'))).toBeOnTheScreen();
  });

  it('shows security/about rows and no out-of-scope entries', async () => {
    renderScreen();
    await screen.findByText('Test');

    expect(screen.getByText(t('more.storage.title'))).toBeOnTheScreen();
    expect(screen.getByText(t('more.about.version', { version: '1.0.0' }))).toBeOnTheScreen();
    expect(screen.queryByText('终端')).toBeNull();
    expect(screen.queryByText('文件管理')).toBeNull();
    expect(screen.queryByText('AI 助手')).toBeNull();
  });
});
