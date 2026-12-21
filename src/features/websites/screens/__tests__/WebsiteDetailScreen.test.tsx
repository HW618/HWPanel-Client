// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as websiteApi from '../../api/websites';
import type { WebsiteDetail, WebsiteSummary } from '../../api/types';
import { WebsiteDetailScreen } from '../WebsiteDetailScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockBack = jest.fn();
const mockPush = jest.fn();
const mockParams = { serverId: 'srv-1', siteId: '4' };

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => mockParams,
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

jest.mock('../../api/websites', () => ({
  ...jest.requireActual('../../api/websites'),
  bindWebsiteCertificate: jest.fn(),
  disableWebsiteHttps: jest.fn(),
  fetchCertificates: jest.fn(),
  fetchHttpsConfig: jest.fn(),
  fetchProxyRules: jest.fn(),
  fetchWebsiteDetail: jest.fn(),
  fetchWebsiteDomains: jest.fn(),
  fetchWebsiteSsl: jest.fn(),
  fetchWebsites: jest.fn(),
  operateWebsite: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchWebsites = websiteApi.fetchWebsites as jest.Mock;
const mockFetchDetail = websiteApi.fetchWebsiteDetail as jest.Mock;
const mockFetchDomains = websiteApi.fetchWebsiteDomains as jest.Mock;
const mockFetchSsl = websiteApi.fetchWebsiteSsl as jest.Mock;
const mockFetchProxyRules = websiteApi.fetchProxyRules as jest.Mock;
const mockFetchHttps = websiteApi.fetchHttpsConfig as jest.Mock;
const mockFetchCertificates = websiteApi.fetchCertificates as jest.Mock;
const mockBindCertificate = websiteApi.bindWebsiteCertificate as jest.Mock;
const mockDisableHttps = websiteApi.disableWebsiteHttps as jest.Mock;
const mockOperate = websiteApi.operateWebsite as jest.Mock;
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
            <WebsiteDetailScreen />
          </DangerConfirmProvider>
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
  mockFetchHttps.mockResolvedValue({
    certificate: {
      autoRenew: true,
      daysLeft: 12,
      description: '',
      domains: ['blog.example.com'],
      expireDate: '2026-12-12T00:00:00.000Z',
      id: 2,
      organization: 'LE',
      primaryDomain: 'blog.example.com',
      provider: "Let's Encrypt",
      startDate: '2026-09-12T00:00:00.000Z',
      status: 'ready',
      type: 'dv',
    },
    certificateId: 2,
    enable: true,
    httpConfig: 'HTTPToHTTPS',
    httpsPort: '443',
  });
  mockFetchCertificates.mockResolvedValue([
    {
      autoRenew: true,
      daysLeft: 12,
      description: '',
      domains: ['blog.example.com'],
      expireDate: '2026-12-12T00:00:00.000Z',
      id: 2,
      organization: 'LE',
      primaryDomain: 'blog.example.com',
      provider: "Let's Encrypt",
      startDate: '2026-09-12T00:00:00.000Z',
      status: 'ready',
      type: 'dv',
    },
  ]);
  mockBindCertificate.mockResolvedValue(undefined);
  mockDisableHttps.mockResolvedValue(undefined);
  mockOperate.mockResolvedValue(undefined);
  mockFetchProxyRules.mockResolvedValue([
    {
      cache: false,
      cacheTime: 0,
      content: 'location ^~ / { proxy_pass http://127.0.0.1:8080; }',
      cors: false,
      enable: true,
      filePath: '/opt/1panel/www/sites/blog/proxy/root.conf',
      match: '/',
      modifier: '^~',
      name: 'root',
      proxyHost: '$host',
      proxyPass: 'http://127.0.0.1:8080',
      proxySSLName: '$proxy_host',
      replaces: null,
      sni: false,
      sslVerify: false,
    },
    {
      cache: false,
      cacheTime: 0,
      content: 'location ^~ /api { proxy_pass http://127.0.0.1:9090; }',
      cors: false,
      enable: true,
      filePath: '/opt/1panel/www/sites/blog/proxy/api.conf',
      match: '/api',
      modifier: '^~',
      name: 'api',
      proxyHost: '$host',
      proxyPass: 'http://127.0.0.1:9090',
      proxySSLName: '$proxy_host',
      replaces: null,
      sni: false,
      sslVerify: false,
    },
  ]);
});

describe('WebsiteDetailScreen', () => {
  it('shows status, domains, proxy target and certificate', async () => {
    renderScreen();

    expect(await screen.findByText(t('websites.detail.proxy'))).toBeOnTheScreen();
    expect(screen.getAllByText('http://127.0.0.1:8080').length).toBeGreaterThan(0);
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

  it('lists proxy rules and opens the rule editor', async () => {
    renderScreen();
    await screen.findByText(t('websites.detail.rulesTitle'));

    expect(screen.getByText(t('websites.detail.ruleDefault'))).toBeOnTheScreen();
    expect(screen.getByText('/api')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('website-proxy-rule-1'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/website/[siteId]/rules/[ruleIndex]',
      params: { ruleIndex: '1', serverId: 'srv-1', siteId: '4' },
    });
  });

  it('offers R3 actions but no delete or certificate application', async () => {
    renderScreen();
    await screen.findByText("Let's Encrypt");

    expect(screen.getByTestId('website-toggle-status')).toBeOnTheScreen();
    expect(screen.getByTestId('website-manage-domains')).toBeOnTheScreen();
    expect(screen.getByTestId('website-renew-certificate')).toBeOnTheScreen();
    expect(screen.queryByText('删除网站')).toBeNull();
    expect(screen.queryByText('申请证书')).toBeNull();
  });

  it('stops the site after confirmation and reads back', async () => {
    let reads = 0;
    mockFetchDetail.mockImplementation(() =>
      Promise.resolve(detail({ status: reads++ === 0 ? 'Running' : 'Stopped' })),
    );
    renderScreen();
    await screen.findByText("Let's Encrypt");

    fireEvent.press(screen.getByTestId('website-toggle-status'));
    expect(
      await screen.findByText(
        t('websites.actions.stopTitle', { domain: 'blog.example.com' }),
      ),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('danger-confirm-confirm'));

    await waitFor(() =>
      expect(websiteApi.operateWebsite).toHaveBeenCalledWith(
        expect.anything(),
        4,
        'stop',
      ),
    );
    expect(await screen.findByText(t('websites.actions.stoppedToast'))).toBeOnTheScreen();
  });

  it('binds a matching certificate from the sheet', async () => {
    mockFetchWebsites.mockResolvedValue([summary({ sslDaysLeft: null, sslExpireDate: '' })]);
    mockFetchHttps
      .mockResolvedValueOnce({
        certificate: null,
        certificateId: 0,
        enable: false,
        httpConfig: '',
        httpsPort: '443',
      })
      .mockResolvedValue({
        certificate: null,
        certificateId: 2,
        enable: true,
        httpConfig: 'HTTPToHTTPS',
        httpsPort: '443',
      });
    renderScreen();
    await screen.findByText(t('websites.detail.noSsl'));

    fireEvent.press(screen.getByTestId('website-bind-certificate'));
    expect(await screen.findByTestId('website-bind-sheet')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('cert-option-2'));
    fireEvent.press(screen.getByTestId('website-bind-confirm'));

    await waitFor(() =>
      expect(mockBindCertificate).toHaveBeenCalledWith(expect.anything(), 4, 2),
    );
    expect(await screen.findByText(t('websites.https.enabledToast'))).toBeOnTheScreen();
  });

  it('rebinds another matching certificate while HTTPS stays enabled', async () => {
    const second = {
      autoRenew: true,
      daysLeft: 90,
      description: '',
      domains: ['blog.example.com'],
      expireDate: '2027-03-01T00:00:00.000Z',
      id: 3,
      organization: 'LE',
      primaryDomain: 'blog.example.com',
      provider: "Let's Encrypt",
      startDate: '2026-12-01T00:00:00.000Z',
      status: 'ready',
      type: 'dv',
    };
    mockFetchCertificates.mockResolvedValue([
      {
        autoRenew: true,
        daysLeft: 12,
        description: '',
        domains: ['blog.example.com'],
        expireDate: '2026-12-12T00:00:00.000Z',
        id: 2,
        organization: 'LE',
        primaryDomain: 'blog.example.com',
        provider: "Let's Encrypt",
        startDate: '2026-09-12T00:00:00.000Z',
        status: 'ready',
        type: 'dv',
      },
      second,
    ]);
    let rebound = false;
    mockFetchHttps.mockImplementation(async () => ({
      certificate: rebound ? second : null,
      certificateId: rebound ? 3 : 2,
      enable: true,
      httpConfig: 'HTTPToHTTPS',
      httpsPort: '443',
    }));
    mockBindCertificate.mockImplementation(async () => {
      rebound = true;
    });
    renderScreen();
    await screen.findByText("Let's Encrypt");

    fireEvent.press(screen.getByTestId('website-rebind-certificate'));
    expect(await screen.findByTestId('website-bind-sheet')).toBeOnTheScreen();
    fireEvent.press(await screen.findByTestId('cert-option-3'));

    await waitFor(() =>
      expect(screen.queryByTestId('cert-option-2')).toBeNull(),
    );
    fireEvent.press(screen.getByTestId('website-bind-confirm'));

    await waitFor(() =>
      expect(mockBindCertificate).toHaveBeenCalledWith(expect.anything(), 4, 3),
    );
    expect(await screen.findByText(t('websites.https.reboundToast'))).toBeOnTheScreen();
  });

  it('goes back from the header', async () => {
    renderScreen();
    await screen.findByText("Let's Encrypt");

    fireEvent.press(screen.getByTestId('website-detail-back'));

    expect(mockBack).toHaveBeenCalled();
  });
});
