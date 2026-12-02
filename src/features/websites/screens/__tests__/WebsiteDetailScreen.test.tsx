// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as websiteApi from '../../api/websites';
import type { WebsiteDetail, WebsiteSummary } from '../../api/types';
import { WebsiteDetailScreen } from '../WebsiteDetailScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockBack = jest.fn();
const mockParams = { serverId: 'srv-1', siteId: '4' };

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

jest.mock('@/features/servers/api/session', () => ({
  openServerSession: jest.fn(),
}));

jest.mock('../../api/websites', () => ({
  ...jest.requireActual('../../api/websites'),
  fetchWebsiteDetail: jest.fn(),
  fetchWebsiteDomains: jest.fn(),
  fetchWebsiteSsl: jest.fn(),
  fetchWebsites: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchWebsites = websiteApi.fetchWebsites as jest.Mock;
const mockFetchDetail = websiteApi.fetchWebsiteDetail as jest.Mock;
const mockFetchDomains = websiteApi.fetchWebsiteDomains as jest.Mock;
const mockFetchSsl = websiteApi.fetchWebsiteSsl as jest.Mock;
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
  };
}

function summary(overrides: Partial<WebsiteSummary> = {}): WebsiteSummary {
  return {
    alias: '',
    appName: '',
    favorite: false,
    id: 4,
    primaryDomain: 'blog.example.com',
    remark: '',
    runtimeName: '',
    runtimeType: '',
    sitePath: '/opt/1panel/www/sites/blog',
    sslDaysLeft: 12,
    sslExpireDate: '2026-12-12T00:00:00.000Z',
    status: 'Running',
    type: 'proxy',
    ...overrides,
  };
}

function detail(overrides: Partial<WebsiteDetail> = {}): WebsiteDetail {
  return {
    alias: '',
    appName: '',
    favorite: false,
    id: 4,
    primaryDomain: 'blog.example.com',
    protocol: 'HTTP',
    proxy: 'http://127.0.0.1:8080',
    proxyType: 'tcp',
    remark: '',
    runtimeName: '',
    runtimeType: '',
    siteDir: '',
    sitePath: '/opt/1panel/www/sites/blog',
    status: 'Running',
    type: 'proxy',
    websiteGroupId: 9,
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
          <WebsiteDetailScreen />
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
  mockFetchWebsites.mockResolvedValue([summary()]);
  mockFetchDetail.mockResolvedValue(detail());
  mockFetchDomains.mockResolvedValue([
    { domain: 'blog.example.com', port: 80, ssl: false },
    { domain: 'www.example.com', port: 443, ssl: true },
  ]);
  mockFetchSsl.mockResolvedValue({
    daysLeft: 12,
    expireDate: '2026-12-12T00:00:00.000Z',
    provider: "Let's Encrypt",
    startDate: '2026-09-12T00:00:00.000Z',
    status: 'ready',
  });
});

describe('WebsiteDetailScreen', () => {
  it('shows status, domains, proxy target and certificate', async () => {
    renderScreen();

    expect(await screen.findByText(t('websites.detail.proxy'))).toBeOnTheScreen();
    expect(screen.getByText('http://127.0.0.1:8080')).toBeOnTheScreen();
    expect(screen.getByText('blog.example.com, www.example.com')).toBeOnTheScreen();
    expect(screen.getByText('80, 443')).toBeOnTheScreen();
    expect(screen.getByText(t('status.website.running'))).toBeOnTheScreen();

    await screen.findByText("Let's Encrypt");
    expect(screen.getByText(t('websites.detail.startDate'))).toBeOnTheScreen();
    expect(screen.getByText('2026-09-12')).toBeOnTheScreen();
    expect(screen.getByText('2026-12-12')).toBeOnTheScreen();
    expect(screen.getByTestId('website-ssl-bar')).toBeOnTheScreen();
    expect(screen.getByText(t('websites.detail.footnote'))).toBeOnTheScreen();
  });

  it('skips the certificate request for sites without HTTPS', async () => {
    mockFetchWebsites.mockResolvedValue([summary({ sslDaysLeft: null, sslExpireDate: '' })]);
    renderScreen();

    expect(await screen.findByText(t('websites.detail.noSsl'))).toBeOnTheScreen();
    await waitFor(() => expect(mockFetchDetail).toHaveBeenCalled());
    expect(mockFetchSsl).not.toHaveBeenCalled();
  });

  it('shows the site root for non-proxy sites', async () => {
    mockFetchWebsites.mockResolvedValue([summary({ type: 'static' })]);
    mockFetchDetail.mockResolvedValue(
      detail({ proxy: '', siteDir: '/opt/1panel/www/sites/blog/index', type: 'static' }),
    );
    renderScreen();

    expect(await screen.findByText(t('websites.detail.site'))).toBeOnTheScreen();
    expect(screen.getByText('/opt/1panel/www/sites/blog/index')).toBeOnTheScreen();
    expect(screen.queryByText(t('websites.detail.proxy'))).toBeNull();
  });

  it('keeps advanced website write actions out of the detail view', async () => {
    renderScreen();
    await screen.findByText("Let's Encrypt");

    expect(screen.queryByText('编辑')).toBeNull();
    expect(screen.queryByText('删除网站')).toBeNull();
    expect(screen.queryByText('续签证书')).toBeNull();
    expect(screen.queryByText('停止网站')).toBeNull();
  });

  it('goes back from the header', async () => {
    renderScreen();
    await screen.findByText("Let's Encrypt");

    fireEvent.press(screen.getByTestId('website-detail-back'));

    expect(mockBack).toHaveBeenCalled();
  });
});
