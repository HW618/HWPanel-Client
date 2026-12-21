// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as appsApi from '../../api/apps';
import type { AppDetail } from '../../api/types';
import { AppDetailScreen } from '../AppDetailScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({
    appId: '23',
    description: 'Open source web server',
    key: 'openresty',
    name: 'OpenResty',
    serverId: 'srv-1',
  }),
  useRouter: () => ({ back: mockBack, push: mockPush, replace: jest.fn() }),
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

jest.mock('../../api/apps', () => ({
  ...jest.requireActual('../../api/apps'),
  fetchAppDetail: jest.fn(),
  fetchAppVersions: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchVersions = appsApi.fetchAppVersions as jest.Mock;
const mockFetchDetail = appsApi.fetchAppDetail as jest.Mock;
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

function detail(version: string): AppDetail {
  return {
    appId: 23,
    dockerCompose: '',
    formFields: [
      {
        defaultValue: '80',
        envKey: 'PANEL_APP_PORT_HTTP',
        label: 'HTTP 端口',
        random: false,
        required: true,
        rule: '',
        type: 'number',
        values: null,
      },
    ],
    hostMode: false,
    id: 183,
    version,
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
          <AppDetailScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({});
  mockFetchVersions.mockResolvedValue(['1.25.3', '1.21.4']);
  mockFetchDetail.mockImplementation(async (_session, _id, version: string) => detail(version));
});

describe('AppDetailScreen', () => {
  it('shows versions and defaults to the first one', async () => {
    renderScreen();

    expect(await screen.findByText('Open source web server')).toBeOnTheScreen();
    await waitFor(() =>
      expect(mockFetchDetail).toHaveBeenCalledWith(expect.anything(), 23, '1.25.3'),
    );
    expect(screen.getByText(t('apps.detail.paramCount', { count: 1 }))).toBeOnTheScreen();
  });

  it('reloads the detail when another version is picked', async () => {
    renderScreen();
    await screen.findByText('1.21.4');

    fireEvent.press(screen.getByTestId('app-version-1.21.4'));

    await waitFor(() =>
      expect(mockFetchDetail).toHaveBeenCalledWith(expect.anything(), 23, '1.21.4'),
    );
  });

  it('navigates to the install form with the selected version', async () => {
    renderScreen();
    await screen.findByText('1.25.3');

    fireEvent.press(screen.getByTestId('app-detail-install'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/apps/catalog/[appId]/install',
      params: {
        appId: '23',
        key: 'openresty',
        name: 'OpenResty',
        serverId: 'srv-1',
        version: '1.25.3',
      },
    });
  });

  it('shows a retry state when versions fail to load', async () => {
    mockFetchVersions.mockRejectedValue(new Error('boom'));
    renderScreen();

    expect(await screen.findByTestId('app-detail-error')).toBeOnTheScreen();
    expect(screen.getByText(t('apps.retry'))).toBeOnTheScreen();
  });

  it('goes back from the header', async () => {
    renderScreen();
    await screen.findByText('1.25.3');

    fireEvent.press(screen.getByTestId('app-detail-back'));

    expect(mockBack).toHaveBeenCalled();
  });
});
