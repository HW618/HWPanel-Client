// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import { ToolboxScreen } from '../ToolboxScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const params = { serverId: 'srv-1' };
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => params,
  useRouter: () => ({ back: mockBack, push: mockPush, replace: mockReplace }),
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

const mockGetServer = registryApi.getServer as jest.Mock;
const mockListServers = registryApi.listServers as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const t = i18n.t.bind(i18n);

function server(): ServerRecord {
  return {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: 'https://panel.example.com',
    id: 'srv-1',
    isDefault: true,
    name: 'Test panel',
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
          <ToolboxScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetServer.mockResolvedValue(server());
  mockListServers.mockResolvedValue([server()]);
  mockOpenSession.mockResolvedValue({ request: jest.fn() });
});

describe('ToolboxScreen', () => {
  it('lists cleanup, SSH and Fail2ban entries', async () => {
    renderScreen();

    expect(await screen.findByText(t('toolbox.hub.diskClean'))).toBeTruthy();
    expect(screen.getByText(t('toolbox.hub.ssh'))).toBeTruthy();
    expect(screen.getByText(t('toolbox.hub.fail2ban'))).toBeTruthy();
  });

  it('opens each toolbox page with the active server', async () => {
    renderScreen();
    await screen.findByTestId('toolbox-entry-disk-clean');

    fireEvent.press(screen.getByTestId('toolbox-entry-disk-clean'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/toolbox/disk-clean',
      params: { serverId: 'srv-1' },
    });

    fireEvent.press(screen.getByTestId('toolbox-entry-ssh'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/toolbox/ssh',
      params: { serverId: 'srv-1' },
    });

    fireEvent.press(screen.getByTestId('toolbox-entry-fail2ban'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/toolbox/fail2ban',
      params: { serverId: 'srv-1' },
    });
  });
});
