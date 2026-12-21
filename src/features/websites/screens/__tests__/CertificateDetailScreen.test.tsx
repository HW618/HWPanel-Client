// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as websiteApi from '../../api/websites';
import { CertificateDetailScreen } from '../CertificateDetailScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ certId: '2', serverId: 'srv-1' }),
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

jest.mock('../../api/websites', () => ({
  ...jest.requireActual('../../api/websites'),
  bindWebsiteCertificate: jest.fn(),
  fetchCertificate: jest.fn(),
  fetchHttpsConfig: jest.fn(),
  fetchWebsites: jest.fn(),
  renewCertificate: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchCertificate = websiteApi.fetchCertificate as jest.Mock;
const mockFetchHttps = websiteApi.fetchHttpsConfig as jest.Mock;
const mockFetchWebsites = websiteApi.fetchWebsites as jest.Mock;
const mockBind = websiteApi.bindWebsiteCertificate as jest.Mock;
const mockRenew = websiteApi.renewCertificate as jest.Mock;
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

function certificate() {
  return {
    autoRenew: false,
    daysLeft: 10,
    description: '',
    domains: ['blog.example.com', 'www.example.com'],
    expireDate: '2026-12-11T00:00:00.000Z',
    id: 2,
    message: '',
    organization: 'LE',
    primaryDomain: 'blog.example.com',
    provider: 'manual',
    startDate: '2026-12-01T00:00:00.000Z',
    status: 'ready',
    type: 'dv',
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
          <CertificateDetailScreen />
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
  mockFetchCertificate.mockResolvedValue(certificate());
  mockFetchWebsites.mockResolvedValue([
    {
      alias: '',
      appName: '',
      id: 1,
      primaryDomain: 'site.example.com',
      remark: '',
      runtimeName: '',
      runtimeType: '',
      sitePath: '/opt/1panel/www/sites/site.example.com',
      sslDaysLeft: 10,
      sslExpireDate: '2026-12-11T00:00:00.000Z',
      status: 'Running',
      type: 'static',
    },
  ]);
  mockFetchHttps.mockResolvedValue({
    certificate: null,
    certificateId: 2,
    enable: true,
    httpConfig: 'HTTPToHTTPS',
    httpsPort: '443',
  });
  mockRenew.mockResolvedValue(undefined);
  mockBind.mockResolvedValue(undefined);
});

describe('CertificateDetailScreen', () => {
  it('shows certificate info', async () => {
    renderScreen();

    expect(await screen.findByText('blog.example.com')).toBeOnTheScreen();
    expect(screen.getByText('manual')).toBeOnTheScreen();
    expect(
      screen.getByText('blog.example.com, www.example.com'),
    ).toBeOnTheScreen();
    expect(screen.getByText('2026-12-11')).toBeOnTheScreen();
  });

  it('shows the site currently bound to the certificate', async () => {
    renderScreen();

    expect(await screen.findByText('site.example.com')).toBeOnTheScreen();
    expect(screen.getByText(t('websites.certs.boundTo'))).toBeOnTheScreen();
    await waitFor(() => expect(mockFetchHttps).toHaveBeenCalledWith(expect.anything(), 1));
  });

  it('binds the certificate to another covered site', async () => {
    mockFetchWebsites.mockResolvedValue([
      {
        alias: '',
        appName: '',
        id: 1,
        primaryDomain: 'site.example.com',
        remark: '',
        runtimeName: '',
        runtimeType: '',
        sitePath: '/opt/1panel/www/sites/site.example.com',
        sslDaysLeft: 10,
        sslExpireDate: '2026-12-11T00:00:00.000Z',
        status: 'Running',
        type: 'static',
      },
      {
        alias: '',
        appName: '',
        id: 2,
        primaryDomain: 'www.example.com',
        remark: '',
        runtimeName: '',
        runtimeType: '',
        sitePath: '/opt/1panel/www/sites/www.example.com',
        sslDaysLeft: null,
        sslExpireDate: '',
        status: 'Running',
        type: 'static',
      },
    ]);
    let secondBound = false;
    mockFetchHttps.mockImplementation(async (_session, id: number) => ({
      certificate: null,
      certificateId: id === 1 || (id === 2 && secondBound) ? 2 : 0,
      enable: id === 1 || (id === 2 && secondBound),
      httpConfig: 'HTTPToHTTPS',
      httpsPort: '443',
    }));
    mockBind.mockImplementation(async (_session, id: number) => {
      if (id === 2) {
        secondBound = true;
      }
    });
    renderScreen();
    await screen.findByText('blog.example.com');

    fireEvent.press(screen.getByTestId('cert-bind-site'));
    fireEvent.press(await screen.findByTestId('cert-bind-site-option-2'));
    fireEvent.press(screen.getByTestId('cert-bind-confirm'));

    await waitFor(() => expect(mockBind).toHaveBeenCalledWith(expect.anything(), 2, 2));
    expect(await screen.findByText(t('websites.certs.bindSuccess'))).toBeOnTheScreen();
  });

  it('submits a renewal once and shows "accepted", not success', async () => {
    renderScreen();
    await screen.findByText('blog.example.com');

    fireEvent.press(screen.getByTestId('cert-renew'));

    await waitFor(() => expect(mockRenew).toHaveBeenCalledWith(expect.anything(), 2));
    expect(
      await screen.findByText(t('websites.certs.renewAccepted')),
    ).toBeOnTheScreen();
    expect(screen.queryByText(t('websites.certs.renewConfirmed'))).toBeNull();
    expect(screen.getByTestId('cert-renew').props.accessibilityState.disabled).toBe(true);
  });

  it('does not submit when the panel is unavailable', async () => {
    mockRenew.mockRejectedValue(new Error('offline'));
    renderScreen();
    await screen.findByText('blog.example.com');

    fireEvent.press(screen.getByTestId('cert-renew'));

    expect(await screen.findByText(t('websites.certs.renewFailed'))).toBeOnTheScreen();
    expect(mockRenew).toHaveBeenCalledTimes(1);
  });

  it('shows an issuance in progress without claiming success', async () => {
    mockFetchCertificate.mockResolvedValue({
      ...certificate(),
      daysLeft: null,
      expireDate: '2026-12-02T00:00:00.000Z',
      startDate: '',
      status: 'applying',
    });
    renderScreen();

    expect(await screen.findByTestId('cert-issue-state')).toBeOnTheScreen();
    expect(screen.getByText(t('websites.certs.renewAccepted'))).toBeOnTheScreen();
    expect(screen.queryByText(t('websites.certs.renewConfirmed'))).toBeNull();
  });

  it('surfaces the panel issuance failure message', async () => {
    mockFetchCertificate.mockResolvedValue({
      ...certificate(),
      daysLeft: null,
      message: 'acme: rejectedIdentifier',
      status: 'applyError',
    });
    renderScreen();

    expect(await screen.findByText('acme: rejectedIdentifier')).toBeOnTheScreen();
    expect(screen.getByTestId('cert-issue-state')).toBeOnTheScreen();
  });

  it('goes back from the header', async () => {
    renderScreen();
    await screen.findByText('blog.example.com');

    fireEvent.press(screen.getByTestId('cert-detail-back'));

    expect(mockBack).toHaveBeenCalled();
  });
});
