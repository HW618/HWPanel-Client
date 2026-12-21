// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as appsApi from '../../api/apps';
import type { InstalledApp, InstalledParam } from '../../api/types';
import { InstalledAppDetailScreen } from '../InstalledAppDetailScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-crypto', () => ({
  randomUUID: () => 'task-uuid',
}));

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: '7', serverId: 'srv-1' }),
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
  fetchInstalledApps: jest.fn(),
  fetchInstalledParams: jest.fn(),
  fetchUpgradeVersions: jest.fn(),
  operateApp: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchInstalled = appsApi.fetchInstalledApps as jest.Mock;
const mockFetchParams = appsApi.fetchInstalledParams as jest.Mock;
const mockFetchUpgrade = appsApi.fetchUpgradeVersions as jest.Mock;
const mockOperate = appsApi.operateApp as jest.Mock;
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

function installed(overrides: Partial<InstalledApp> = {}): InstalledApp {
  return {
    appKey: 'redis',
    appName: 'Redis',
    canUpdate: true,
    container: '1Panel-redis-demo',
    createdAt: '2026-11-30 10:00:00',
    httpPort: 6379,
    icon: '',
    id: 7,
    name: 'redis-demo',
    path: '/opt/1panel/apps/redis/redis-demo',
    status: 'Running',
    version: '7.2.4',
    ...overrides,
  };
}

function params(): InstalledParam[] {
  return [
    { key: 'PANEL_REDIS_ROOT_PASSWORD', label: '密码', sensitive: true, value: 's3cret' },
    { key: 'PANEL_APP_PORT', label: '端口', sensitive: false, value: '6379' },
  ];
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
            <InstalledAppDetailScreen />
          </DangerConfirmProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({});
  mockFetchInstalled.mockResolvedValue([installed()]);
  mockFetchParams.mockResolvedValue(params());
  mockFetchUpgrade.mockResolvedValue([
    { detailId: 184, version: '7.2.5' },
    { detailId: 185, version: '7.4.0' },
  ]);
  mockOperate.mockResolvedValue(undefined);
});

describe('InstalledAppDetailScreen', () => {
  it('renders the summary and masks sensitive parameters until revealed', async () => {
    renderScreen();

    expect(await screen.findByText('redis-demo')).toBeOnTheScreen();
    expect(screen.getByText(t('apps.detailPage.path'))).toBeOnTheScreen();
    expect(
      await screen.findByTestId('installed-param-PANEL_REDIS_ROOT_PASSWORD'),
    ).toHaveTextContent('••••••••');
    expect(screen.getByTestId('installed-param-PANEL_APP_PORT')).toHaveTextContent('6379');

    fireEvent.press(screen.getByTestId('installed-param-toggle-PANEL_REDIS_ROOT_PASSWORD'));

    expect(await screen.findByText(t('apps.detailPage.hideParam'))).toBeOnTheScreen();
    await waitFor(() =>
      expect(screen.getByTestId('installed-param-PANEL_REDIS_ROOT_PASSWORD')).toHaveTextContent(
        's3cret',
      ),
    );
  });

  it('stops the app with a generated task id', async () => {
    renderScreen();
    await screen.findByText('redis-demo');

    fireEvent.press(screen.getByTestId('installed-stop'));

    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith(expect.anything(), {
        installId: 7,
        operate: 'stop',
        taskId: 'task-uuid',
      }),
    );
    expect(await screen.findByText(t('apps.toast.stopped'))).toBeOnTheScreen();
  });

  it('starts a stopped app', async () => {
    mockFetchInstalled.mockResolvedValue([installed({ status: 'Stopped' })]);
    renderScreen();
    await screen.findByText('redis-demo');

    fireEvent.press(screen.getByTestId('installed-start'));

    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ installId: 7, operate: 'start', taskId: 'task-uuid' }),
      ),
    );
  });

  it('upgrades through the version sheet and opens the task page', async () => {
    renderScreen();
    await screen.findByText('redis-demo');

    fireEvent.press(screen.getByTestId('installed-upgrade'));
    expect(await screen.findByText('7.2.5')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('upgrade-version-7.2.5'));
    fireEvent.press(screen.getByTestId('upgrade-confirm'));

    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith(expect.anything(), {
        detailId: 184,
        installId: 7,
        operate: 'upgrade',
        taskId: 'task-uuid',
      }),
    );
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/apps/tasks/[taskId]',
      params: { appName: 'redis-demo', serverId: 'srv-1', taskId: 'task-uuid' },
    });
  });

  it('uninstalls without the optional flags when checkboxes stay unchecked', async () => {
    renderScreen();
    await screen.findByText('redis-demo');

    fireEvent.press(screen.getByTestId('installed-uninstall'));
    expect(await screen.findByText(t('apps.uninstall.title'))).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('danger-confirm-confirm'));

    await waitFor(() => expect(mockOperate).toHaveBeenCalled());
    const body = mockOperate.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(body).toMatchObject({ installId: 7, operate: 'delete', taskId: 'task-uuid' });
    expect(body).not.toHaveProperty('deleteBackup');
    expect(body).not.toHaveProperty('deleteImage');
    expect(mockBack).toHaveBeenCalled();
  });

  it('passes only the checked delete options', async () => {
    renderScreen();
    await screen.findByText('redis-demo');

    fireEvent.press(screen.getByTestId('installed-uninstall'));
    await screen.findByText(t('apps.uninstall.title'));
    fireEvent.press(screen.getByTestId('danger-confirm-check-deleteData'));
    fireEvent.press(screen.getByTestId('danger-confirm-confirm'));

    await waitFor(() => expect(mockOperate).toHaveBeenCalled());
    const body = mockOperate.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(body.deleteBackup).toBe(true);
    expect(body).not.toHaveProperty('deleteImage');
  });
});
