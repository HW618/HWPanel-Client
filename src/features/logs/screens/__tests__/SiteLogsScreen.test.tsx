// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import { clearLogCache, siteCacheId, writeSiteLogCache } from '@/core/logs/cache';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as logsApi from '../../api/logs';
import { SiteLogsScreen } from '../SiteLogsScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';
import * as websiteApi from '@/features/websites/api/websites';

const mockParams = { serverId: 'srv-1', siteId: '4' };
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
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
  fetchSiteLogPage: jest.fn(),
}));

jest.mock('@/features/websites/api/websites', () => ({
  ...jest.requireActual('@/features/websites/api/websites'),
  fetchWebsites: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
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

const SITE = {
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
};

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  });
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <SiteLogsScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({});
  mockWebsites.mockResolvedValue([SITE]);
  mockSiteLog.mockResolvedValue({
    content: '2026/12/01 23:02:08 [error] 99#0: *1 upstream timed out',
    enable: true,
    end: true,
    path: '/opt/1panel/www/sites/blog/log/error.log',
  });
});

afterEach(async () => {
  await clearLogCache('srv-1');
});

describe('SiteLogsScreen', () => {
  it('opens on the error log and hides the status filter', async () => {
    renderScreen();

    await waitFor(() => expect(screen.getByTestId('logs-stream')).toBeOnTheScreen());
    expect(mockSiteLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ logType: 'error.log', siteId: 4 }),
    );
    expect(screen.getByText(t('logs.site.errorsNote'))).toBeOnTheScreen();
    expect(screen.queryByTestId('logs-status-filter')).toBeNull();
  });

  it('keeps the cached tail and offers a retry when the refresh fails', async () => {
    await writeSiteLogCache('srv-1', siteCacheId(4, 'error.log', 100), {
      page: {
        content: 'cached upstream timeout',
        enable: true,
        end: true,
        path: '/opt/1panel/www/sites/blog/log/error.log',
      },
      pageNumber: 3,
      truncated: false,
    });
    mockSiteLog.mockRejectedValue(new Error('offline'));

    renderScreen();

    expect(await screen.findByText(/cached upstream timeout/)).toBeOnTheScreen();
    // Cached lines render from the placeholder before the failed fetch settles;
    // the stale banner only exists once the error commit lands.
    expect(await screen.findByTestId('logs-refresh-failed')).toBeOnTheScreen();
  });

  it('switches to access logs and filters the loaded range by status class', async () => {
    mockSiteLog.mockResolvedValue({
      content: [
        '192.168.139.3 - - [01/Dec/2026:23:02:08 +0800] "GET / HTTP/1.1" 200 707',
        '192.168.139.3 - - [01/Dec/2026:23:02:17 +0800] "GET /down HTTP/1.1" 502 12',
      ].join('\n'),
      enable: true,
      end: true,
      path: '/opt/1panel/www/sites/blog/log/access.log',
    });
    renderScreen();
    await waitFor(() => expect(screen.getByTestId('logs-stream')).toBeOnTheScreen());

    fireEvent.press(screen.getByTestId('site-logs-tabs-access.log'));
    await waitFor(() =>
      expect(mockSiteLog).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ logType: 'access.log' }),
      ),
    );
    expect(await screen.findByTestId('logs-status-filter')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('logs-status-filter-5xx'));
    await waitFor(() =>
      expect(screen.queryByText(/GET \/ HTTP\/1\.1" 200 707/)).toBeNull(),
    );
    expect(screen.getByText(/GET \/down/)).toBeOnTheScreen();
  });

  it('shows not collected when the panel has disabled this log', async () => {
    mockSiteLog.mockResolvedValue({ content: '', enable: false, end: false, path: '' });
    renderScreen();

    expect(await screen.findByTestId('logs-state-not-collected')).toBeOnTheScreen();
    expect(screen.queryByTestId('logs-state-empty')).toBeNull();
  });

  it('returns to the site', async () => {
    renderScreen();
    fireEvent.press(screen.getByTestId('site-logs-back'));
    expect(mockBack).toHaveBeenCalled();
  });
});
