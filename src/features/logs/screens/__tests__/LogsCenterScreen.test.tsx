// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { i18n } from '@/core/i18n';
import { centerCacheId, clearLogCache, writeCenterLogCache } from '@/core/logs/cache';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as logsApi from '../../api/logs';
import { LogsCenterScreen } from '../LogsCenterScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';
import * as websiteApi from '@/features/websites/api/websites';

const mockParams: { serverId: string } = { serverId: 'srv-1' };
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: jest.fn(), push: mockPush, replace: jest.fn() }),
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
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

jest.mock('../../api/logs', () => ({
  ...jest.requireActual('../../api/logs'),
  fetchLoginLogs: jest.fn(),
  fetchOperationLogs: jest.fn(),
  fetchSiteLogPage: jest.fn(),
  fetchSshLoginLogs: jest.fn(),
  fetchSystemLogPage: jest.fn(),
  fetchSystemLogStatus: jest.fn(),
}));

jest.mock('@/features/websites/api/websites', () => ({
  ...jest.requireActual('@/features/websites/api/websites'),
  fetchWebsites: jest.fn(),
}));

jest.mock('@/features/toolbox/fail2ban/components/BatchBanSheet', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    BatchBanSheet: ({ visible }: { visible: boolean }) =>
      visible ? <Text testID="batch-ban-sheet">sheet</Text> : null,
  };
});

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockOperation = logsApi.fetchOperationLogs as jest.Mock;
const mockLogin = logsApi.fetchLoginLogs as jest.Mock;
const mockSystemPage = logsApi.fetchSystemLogPage as jest.Mock;
const mockSystemStatus = logsApi.fetchSystemLogStatus as jest.Mock;
const mockSsh = logsApi.fetchSshLoginLogs as jest.Mock;
const mockSiteLog = logsApi.fetchSiteLogPage as jest.Mock;
const mockWebsites = websiteApi.fetchWebsites as jest.Mock;
const t = i18n.t.bind(i18n);

function record(): ServerRecord {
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

function site(id: number, domain: string) {
  return {
    alias: '',
    appName: '',
    id,
    primaryDomain: domain,
    remark: '',
    runtimeName: '',
    runtimeType: '',
    sitePath: '/opt/1panel/www/sites/demo',
    sslDaysLeft: null,
    sslExpireDate: '',
    status: 'Running',
    type: 'static',
  };
}

function operationLog() {
  return {
    createdAt: '2026-12-01T22:50:55.000Z',
    detail: '扫描系统垃圾文件',
    id: 55,
    ip: '192.168.139.3',
    method: 'post',
    path: '/toolbox/scan',
    source: 'toolbox',
    status: 'Success',
    user: 'admin',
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
        <DangerConfirmProvider>
          <QueryClientProvider client={queryClient}>
            <LogsCenterScreen />
          </QueryClientProvider>
        </DangerConfirmProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockListServers.mockResolvedValue([record()]);
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({});
  mockOperation.mockResolvedValue({ items: [operationLog()], total: 1 });
  mockLogin.mockResolvedValue({ items: [], total: 0 });
  mockSsh.mockResolvedValue({ items: [], total: 0 });
  mockSystemStatus.mockResolvedValue({
    keywordFilterSupported: true,
    message: '',
    source: 'journalctl',
    version: '255',
  });
  mockSystemPage.mockResolvedValue({
    hasMore: false,
    items: [],
    nextCursor: '',
    source: 'journalctl',
  });
  mockWebsites.mockResolvedValue([site(1, 'demo.local')]);
  mockSiteLog.mockResolvedValue({
    content: '192.168.1.1 - - "GET / HTTP/1.1" 502 707',
    enable: true,
    end: true,
    path: '/opt/1panel/www/sites/demo/log/access.log',
  });
});

afterEach(async () => {
  await clearLogCache('srv-1');
});

describe('LogsCenterScreen', () => {
  it('renders a cached page while the network page is still loading', async () => {
    await writeCenterLogCache('srv-1', centerCacheId('panel-ops', 50), {
      cursor: '',
      hasMore: false,
      lines: ['cached operation line'],
      system: false,
      total: 1,
    });
    mockOperation.mockReturnValue(new Promise(() => {}));

    renderScreen();

    expect(await screen.findByText(/cached operation line/)).toBeOnTheScreen();
  });

  it('keeps the cached page and offers a retry when the refresh fails', async () => {
    await writeCenterLogCache('srv-1', centerCacheId('panel-ops', 50), {
      cursor: '',
      hasMore: false,
      lines: ['cached operation line'],
      system: false,
      total: 1,
    });
    mockOperation.mockRejectedValue(new Error('offline'));

    renderScreen();

    expect(await screen.findByText(/cached operation line/)).toBeOnTheScreen();
    // Cached lines render from the placeholder before the failed fetch settles;
    // the stale banner only exists once the error commit lands.
    expect(await screen.findByTestId('logs-refresh-failed')).toBeOnTheScreen();
    expect(screen.getByTestId('logs-refresh-failed-retry')).toBeOnTheScreen();

    mockOperation.mockResolvedValue({ items: [operationLog()], total: 1 });
    fireEvent.press(screen.getByTestId('logs-refresh-failed-retry'));

    await waitFor(() => expect(screen.queryByTestId('logs-refresh-failed')).toBeNull());
    expect(screen.getByText(/扫描系统垃圾文件/)).toBeOnTheScreen();
  });

  it('does not show cached lines after the account loses permission', async () => {
    await writeCenterLogCache('srv-1', centerCacheId('panel-ops', 50), {
      cursor: '',
      hasMore: false,
      lines: ['cached operation line'],
      system: false,
      total: 1,
    });
    mockOperation.mockRejectedValue(
      new PanelRequestError({ kind: 'permission', message: '没有权限', retryable: false }),
    );

    renderScreen();

    expect(await screen.findByTestId('logs-state-no-permission')).toBeOnTheScreen();
    expect(screen.queryByText(/cached operation line/)).toBeNull();
    expect(screen.queryByTestId('logs-refresh-failed')).toBeNull();
  });

  it('shows operation logs and copies only the loaded lines', async () => {
    renderScreen();

    await waitFor(() => expect(screen.getByTestId('logs-stream')).toBeOnTheScreen());
    expect(screen.getByText(/admin@192\.168\.139\.3/)).toBeOnTheScreen();
    expect(screen.getByText(t('logs.loadedOfTotal', { loaded: 1, total: 1 }))).toBeOnTheScreen();

    fireEvent.press(screen.getByText(t('logs.copy')));
    await waitFor(() =>
      expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
        '[2026-12-01 22:50:55] admin@192.168.139.3 扫描系统垃圾文件 (Success)',
      ),
    );
  });

  it('switches sources and shows the SSH empty state', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByTestId('logs-stream')).toBeOnTheScreen());

    fireEvent.press(screen.getByTestId('logs-source-ssh-login'));
    await waitFor(() => expect(mockSsh).toHaveBeenCalled());
    expect(await screen.findByTestId('logs-state-empty')).toBeOnTheScreen();
  });

  it('hands a failed SSH login IP to Fail2ban', async () => {
    mockSsh.mockResolvedValue({
      items: [
        {
          address: '203.0.113.42',
          area: '',
          authMode: 'password',
          date: '2026-12-02 10:00:00',
          id: '1',
          port: '22',
          status: 'Failed',
          user: 'admin',
        },
        {
          address: '198.51.100.18',
          area: '',
          authMode: 'publickey',
          date: '2026-12-02 09:00:00',
          id: '2',
          port: '22',
          status: 'Success',
          user: 'admin',
        },
      ],
      total: 2,
    });
    renderScreen();
    await waitFor(() => expect(screen.getByTestId('logs-stream')).toBeOnTheScreen());

    fireEvent.press(screen.getByTestId('logs-source-ssh-login'));

    expect(await screen.findByTestId('logs-ssh-failures')).toBeOnTheScreen();
    expect(screen.getByText('203.0.113.42')).toBeOnTheScreen();
    expect(screen.queryByText('198.51.100.18')).toBeNull();

    fireEvent.press(screen.getByTestId('logs-ban-0'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/toolbox/fail2ban',
      params: { addIp: '203.0.113.42', serverId: 'srv-1' },
    });
  });

  it('opens the batch ban sheet from the SSH failures card', async () => {
    mockSsh.mockResolvedValue({
      items: [
        {
          address: '203.0.113.42',
          area: '',
          authMode: 'password',
          date: '2026-12-02 10:00:00',
          id: '1',
          port: '22',
          status: 'Failed',
          user: 'admin',
        },
      ],
      total: 1,
    });
    renderScreen();
    await waitFor(() => expect(screen.getByTestId('logs-stream')).toBeOnTheScreen());

    fireEvent.press(screen.getByTestId('logs-source-ssh-login'));
    await screen.findByTestId('logs-ssh-failures');

    expect(screen.queryByTestId('batch-ban-sheet')).toBeNull();
    fireEvent.press(screen.getByTestId('logs-batch-ban'));
    expect(await screen.findByTestId('batch-ban-sheet')).toBeOnTheScreen();
  });

  it('surfaces a permission failure instead of claiming there are no records', async () => {
    mockOperation.mockRejectedValue(
      new PanelRequestError({ kind: 'permission', message: '没有权限', retryable: false }),
    );
    renderScreen();

    expect(await screen.findByTestId('logs-state-no-permission')).toBeOnTheScreen();
    expect(screen.queryByTestId('logs-state-empty')).toBeNull();
  });

  it('offers a site picker and only shows the status filter for access logs', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByTestId('logs-stream')).toBeOnTheScreen());

    fireEvent.press(screen.getByTestId('logs-source-site-access'));
    await waitFor(() => expect(mockSiteLog).toHaveBeenCalled());
    expect(await screen.findByTestId('logs-site-picker')).toBeOnTheScreen();
    expect(screen.getByTestId('logs-status-filter')).toBeOnTheScreen();
    expect(mockSiteLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ logType: 'access.log', siteId: 1 }),
    );

    fireEvent.press(screen.getByTestId('logs-source-site-errors'));
    await waitFor(() =>
      expect(mockSiteLog).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ logType: 'error.log' }),
      ),
    );
    await waitFor(() => expect(screen.queryByTestId('logs-status-filter')).toBeNull());
  });

  it('shows not collected for a disabled site log without an error style', async () => {
    mockSiteLog.mockResolvedValue({ content: '', enable: false, end: false, path: '' });
    renderScreen();
    await waitFor(() => expect(screen.getByTestId('logs-stream')).toBeOnTheScreen());

    fireEvent.press(screen.getByTestId('logs-source-site-errors'));
    expect(await screen.findByTestId('logs-state-not-collected')).toBeOnTheScreen();
    expect(screen.queryByTestId('logs-state-unknown')).toBeNull();
  });
});
