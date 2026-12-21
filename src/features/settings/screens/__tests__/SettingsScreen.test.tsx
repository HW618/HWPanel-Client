// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';
import { usePollingStore } from '@/core/preferences/preferences';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';
import { setActiveServerId } from '@/features/servers/hooks/useActiveServerId';

import { SettingsScreen } from '../SettingsScreen';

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

jest.mock('@/features/servers/api/session', () => {
  const openServerSession = jest.fn();
  return { openServerSession, openServerSessionForRecord: openServerSession };
});

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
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

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });
  usePollingStore.setState({ hydrated: true, interval: 5000 });
  setActiveServerId('srv-1');
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  });

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <SettingsScreen />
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
});

describe('SettingsScreen', () => {
  it('shows panel details and the overview, navigation and preference sections', async () => {
    renderScreen();

    expect(await screen.findByText('Test')).toBeOnTheScreen();
    expect(screen.getByText('https://panel.example.com')).toBeOnTheScreen();
    expect(
      screen.getByText(t('settings.profile.version', { version: 'v2.5.1' })),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('settings-default-view')).toBeOnTheScreen();
    expect(screen.getByTestId('settings-overview-modules')).toBeOnTheScreen();
    expect(screen.getByTestId('settings-quick-entries')).toBeOnTheScreen();
    expect(screen.getByTestId('settings-bottom-navigation')).toBeOnTheScreen();
    expect(screen.queryByText('网站管理')).toBeNull();
  });

  it('opens the three settings subpages', async () => {
    renderScreen();
    await screen.findByText('Test');

    fireEvent.press(screen.getByTestId('settings-default-view'));
    fireEvent.press(screen.getByTestId('settings-quick-entries'));
    fireEvent.press(screen.getByTestId('settings-bottom-navigation'));

    expect(mockPush).toHaveBeenNthCalledWith(1, '/(tabs)/settings/overview');
    expect(mockPush).toHaveBeenNthCalledWith(2, '/(tabs)/settings/quick-entries');
    expect(mockPush).toHaveBeenNthCalledWith(3, '/(tabs)/settings/nav');
  });

  it('changes appearance and refresh interval from bottom sheets', async () => {
    renderScreen();
    await screen.findByText('Test');

    fireEvent.press(screen.getByTestId('settings-theme'));
    fireEvent.press(screen.getByTestId('settings-theme-option-dark'));
    expect(useThemeStore.getState().mode).toBe('dark');

    fireEvent.press(screen.getByTestId('settings-polling'));
    fireEvent.press(screen.getByTestId('settings-polling-option-10000'));
    expect(usePollingStore.getState().interval).toBe(10000);
  });
});
