// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as websiteApi from '../../api/websites';
import type { WebsiteSummary } from '../../api/types';
import { WebsitesScreen } from '../WebsitesScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ serverId: 'srv-1' }),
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
  createCertificate: jest.fn(),
  fetchAcmeAccounts: jest.fn(),
  fetchCertificates: jest.fn(),
  fetchHttpsConfig: jest.fn(),
  fetchWebsites: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchWebsites = websiteApi.fetchWebsites as jest.Mock;
const mockFetchCertificates = websiteApi.fetchCertificates as jest.Mock;
const mockFetchHttps = websiteApi.fetchHttpsConfig as jest.Mock;
const mockFetchAcmeAccounts = websiteApi.fetchAcmeAccounts as jest.Mock;
const mockCreateCertificate = websiteApi.createCertificate as jest.Mock;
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
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  });

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <WebsitesScreen />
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
    site({ alias: '博客', sslDaysLeft: 12, sslExpireDate: '2026-12-12T00:00:00.000Z' }),
    site({
      id: 5,
      primaryDomain: 'shop.example.com',
      remark: '商城',
      sslDaysLeft: 200,
      status: 'Stopped',
    }),
    site({ id: 6, primaryDomain: 'old.example.com', sslDaysLeft: null, type: 'proxy' }),
  ]);
  mockFetchCertificates.mockResolvedValue([
    {
      autoRenew: true,
      daysLeft: 12,
      description: '',
      domains: ['blog.example.com'],
      expireDate: '2026-12-12T00:00:00.000Z',
      id: 2,
      message: '',
      organization: 'LE',
      primaryDomain: 'blog.example.com',
      provider: "Let's Encrypt",
      startDate: '2026-09-12T00:00:00.000Z',
      status: 'ready',
      type: 'dv',
    },
  ]);
  mockFetchAcmeAccounts.mockResolvedValue([
    { id: 1, keyType: 'RSA2048', type: 'letsencrypt' },
  ]);
  mockCreateCertificate.mockResolvedValue(7);
  mockFetchHttps.mockImplementation(async (_session, id: number) => ({
    certificate: null,
    certificateId: id === 5 ? 2 : 0,
    enable: id === 5,
    httpConfig: 'HTTPToHTTPS',
    httpsPort: '443',
  }));
});

describe('WebsitesScreen', () => {
  it('renders read-only cards with status and SSL badges', async () => {
    renderScreen();

    expect(await screen.findByText('blog.example.com')).toBeOnTheScreen();
    expect(screen.getByText(t('websites.notice'))).toBeOnTheScreen();
    expect(screen.getAllByText(t('status.website.running')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(t('status.website.stopped')).length).toBeGreaterThan(0);
    expect(screen.getByText(t('status.ssl.days', { days: 12 }))).toBeOnTheScreen();
    expect(screen.getByTestId('website-ssl-expire-4')).toHaveTextContent(/2026-12-12/);
    expect(screen.getByText(t('status.ssl.days', { days: 200 }))).toBeOnTheScreen();
    expect(screen.getByText(t('status.ssl.none'))).toBeOnTheScreen();
    expect(
      screen.getAllByText(
        t('websites.list.runtime', {
          runtime: t('websites.list.unknownRuntime'),
          type: t('websites.types.static'),
        }),
      ).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText(
        t('websites.list.runtime', {
          runtime: t('websites.list.unknownRuntime'),
          type: t('websites.types.proxy'),
        }),
      ),
    ).toBeOnTheScreen();
  });

  it('filters by status and certificate warning', async () => {
    renderScreen();
    await screen.findByText('blog.example.com');

    fireEvent.press(screen.getByTestId('websites-filter-stopped'));
    expect(screen.getByText('shop.example.com')).toBeOnTheScreen();
    expect(screen.queryByText('blog.example.com')).toBeNull();

    fireEvent.press(screen.getByTestId('websites-filter-sslWarning'));
    expect(screen.getByText('blog.example.com')).toBeOnTheScreen();
    expect(screen.queryByText('shop.example.com')).toBeNull();
    expect(screen.queryByText('old.example.com')).toBeNull();
  });

  it('searches by domain or remark on submit', async () => {
    renderScreen();
    await screen.findByText('blog.example.com');

    fireEvent.changeText(screen.getByTestId('websites-search'), ' 商城 ');
    fireEvent(screen.getByTestId('websites-search'), 'submitEditing');

    expect(screen.getByText('shop.example.com')).toBeOnTheScreen();
    expect(screen.queryByText('blog.example.com')).toBeNull();
  });

  it('opens the read-only detail page', async () => {
    renderScreen();
    await screen.findByText('blog.example.com');

    fireEvent.press(screen.getByTestId('website-card-4'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/website/[siteId]',
      params: { serverId: 'srv-1', siteId: '4' },
    });
  });

  it('offers the create entry but no delete/renew affordances', async () => {
    renderScreen();
    await screen.findByText('blog.example.com');

    expect(screen.getByTestId('websites-create')).toBeOnTheScreen();
    expect(screen.getByTestId('websites-create-bottom')).toBeOnTheScreen();
    expect(screen.queryByText('删除网站')).toBeNull();
    expect(screen.queryByText('证书续签')).toBeNull();
    expect(screen.queryByText('编辑配置')).toBeNull();
  });

  it('opens the create form with the active server', async () => {
    renderScreen();
    await screen.findByText('blog.example.com');

    fireEvent.press(screen.getByTestId('websites-create'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/website/new',
      params: { serverId: 'srv-1' },
    });
  });

  it('opens the certificate tab and its detail', async () => {
    renderScreen();
    await screen.findByText('blog.example.com');

    fireEvent.press(screen.getByTestId('websites-tab-certificates'));

    expect(await screen.findByTestId('cert-card-2')).toBeOnTheScreen();
    expect(await screen.findByTestId('cert-bound-2')).toHaveTextContent(
      /shop\.example\.com/,
    );
    expect(screen.queryByTestId('websites-create-bottom')).toBeNull();
    expect(screen.getByTestId('certificates-apply-bottom')).toBeOnTheScreen();
    expect(screen.getByText(t('websites.certs.emptyBody'))).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('cert-card-2'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/website/certificates/[certId]',
      params: { certId: '2', serverId: 'srv-1' },
    });
  });

  it('applies for an HTTP-01 certificate with the panel ACME account', async () => {
    renderScreen();
    await screen.findByText('blog.example.com');

    fireEvent.press(screen.getByTestId('websites-tab-certificates'));
    await screen.findByTestId('cert-card-2');
    fireEvent.press(screen.getByTestId('certificates-apply-bottom'));

    expect(await screen.findByTestId('cert-apply-sheet')).toBeOnTheScreen();
    expect(await screen.findByText(t('websites.certs.applyChip'))).toBeOnTheScreen();

    fireEvent.changeText(
      await screen.findByTestId('cert-apply-domain-input'),
      ' New.Example.com ',
    );
    fireEvent.press(screen.getByTestId('cert-apply-submit'));

    await waitFor(() =>
      expect(mockCreateCertificate).toHaveBeenCalledWith(expect.anything(), {
        acmeAccountId: 1,
        autoRenew: true,
        keyType: 'RSA2048',
        primaryDomain: 'new.example.com',
      }),
    );
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/(tabs)/website/certificates/[certId]',
      params: { certId: '7', created: '1', serverId: 'srv-1' },
    });
  });

  it('blocks certificate apply when the panel has no ACME account', async () => {
    mockFetchAcmeAccounts.mockResolvedValue([]);
    renderScreen();
    await screen.findByText('blog.example.com');

    fireEvent.press(screen.getByTestId('websites-tab-certificates'));
    await screen.findByTestId('cert-card-2');
    fireEvent.press(screen.getByTestId('certificates-apply-bottom'));

    expect(await screen.findByTestId('cert-apply-no-account')).toBeOnTheScreen();
    expect(screen.getByTestId('cert-apply-submit')).toBeDisabled();
    expect(screen.queryByTestId('cert-apply-domain-input')).toBeNull();
  });

  it('shows an empty state when the panel has no websites', async () => {
    mockFetchWebsites.mockResolvedValue([]);
    renderScreen();

    expect(await screen.findByText(t('websites.list.emptyTitle'))).toBeOnTheScreen();
  });

  it('shows the panel error and retries', async () => {
    mockFetchWebsites.mockRejectedValueOnce(new Error('boom'));
    renderScreen();

    expect(await screen.findByText(t('websites.list.error'))).toBeOnTheScreen();

    fireEvent.press(screen.getByText(t('websites.retry')));

    await waitFor(() => expect(mockFetchWebsites).toHaveBeenCalledTimes(2));
  });
});
