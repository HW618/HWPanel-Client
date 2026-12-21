// i18n-allow-cjk-file -- assertions exercise the zh-CN form copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { PanelSession } from '@/core/auth/PanelSession';
import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as websiteApi from '../../api/websites';
import type { WebsiteSummary } from '../../api/types';
import { CreateWebsiteScreen } from '../CreateWebsiteScreen';

import { serverConnectionKeys } from '@/features/servers/api/serverConnectionCache';
import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockBack = jest.fn();
const mockNavigate = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ serverId: 'srv-1' }),
  useRouter: () => ({
    back: mockBack,
    navigate: mockNavigate,
    push: jest.fn(),
    replace: mockReplace,
  }),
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
  createWebsite: jest.fn(),
  fetchCertificates: jest.fn(),
  fetchHttpsConfig: jest.fn(),
  fetchWebsites: jest.fn(),
  findWebsiteIdByDomain: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchWebsites = websiteApi.fetchWebsites as jest.Mock;
const mockCreateWebsite = websiteApi.createWebsite as jest.Mock;
const mockFindId = websiteApi.findWebsiteIdByDomain as jest.Mock;
const mockFetchCertificates = websiteApi.fetchCertificates as jest.Mock;
const mockFetchHttps = websiteApi.fetchHttpsConfig as jest.Mock;
const mockBindCertificate = websiteApi.bindWebsiteCertificate as jest.Mock;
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

function existingSite(): WebsiteSummary {
  return {
    alias: '',
    appName: '',
    id: 1,
    primaryDomain: 'demo.local',
    remark: '',
    runtimeName: '',
    runtimeType: '',
    sitePath: '',
    sslDaysLeft: null,
    sslExpireDate: '',
    status: 'Running',
    type: 'proxy',
  };
}

function certificate() {
  return {
    autoRenew: true,
    daysLeft: 90,
    description: '',
    domains: ['new.local'],
    expireDate: '2027-03-01T00:00:00.000Z',
    id: 2,
    message: '',
    organization: 'LE',
    primaryDomain: 'new.local',
    provider: "Let's Encrypt",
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
  // Seed the connection and list caches so the form is interactive on the
  // first press instead of racing the session/list queries.
  queryClient.setQueryData(serverConnectionKeys.record('srv-1'), record());
  queryClient.setQueryData(serverConnectionKeys.session('srv-1'), {} as PanelSession);
  queryClient.setQueryData(websiteApi.websiteKeys.list('srv-1'), [existingSite()]);
  queryClient.setQueryData(websiteApi.websiteKeys.certificates('srv-1'), [certificate()]);

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <CreateWebsiteScreen />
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
  mockFetchWebsites.mockResolvedValue([existingSite()]);
  mockCreateWebsite.mockResolvedValue(undefined);
  mockFindId.mockResolvedValue(9);
  mockFetchCertificates.mockResolvedValue([certificate()]);
  mockFetchHttps.mockResolvedValue({
    certificate: null,
    certificateId: 2,
    enable: true,
    httpConfig: 'HTTPToHTTPS',
    httpsPort: '443',
  });
  mockBindCertificate.mockResolvedValue(undefined);
});

describe('CreateWebsiteScreen', () => {
  it('validates the required fields before opening the diff', async () => {
    renderScreen();
    await screen.findByText(t('websites.create.title'));

    fireEvent.press(screen.getByTestId('website-create-preview'));

    expect(screen.getByText(t('websites.create.errors.domainRequired'))).toBeOnTheScreen();
    expect(screen.getByText(t('websites.create.errors.upstreamHostRequired'))).toBeOnTheScreen();
    expect(screen.queryByTestId('website-create-sheet')).toBeNull();
  });

  it('reports a duplicate domain', async () => {
    renderScreen();
    await screen.findByText(t('websites.create.title'));

    fireEvent.changeText(screen.getByTestId('website-create-domain-input'), 'demo.local');
    fireEvent.changeText(screen.getByTestId('website-create-host-input'), '127.0.0.1');
    fireEvent.changeText(screen.getByTestId('website-create-port-input'), '8080');
    fireEvent.press(screen.getByTestId('website-create-preview'));

    expect(
      screen.getByText(t('websites.create.errors.duplicateDomain', { domain: 'demo.local' })),
    ).toBeOnTheScreen();
  });

  it('shows the save-before diff and creates the site', async () => {
    renderScreen();
    await screen.findByText(t('websites.create.title'));

    fireEvent.changeText(screen.getByTestId('website-create-domain-input'), 'New.Local');
    fireEvent.changeText(screen.getByTestId('website-create-host-input'), '127.0.0.1');
    fireEvent.changeText(screen.getByTestId('website-create-port-input'), '8080');
    fireEvent.press(screen.getByTestId('website-create-preview'));

    expect(screen.getByText(t('websites.create.previewTitle'))).toBeOnTheScreen();
    expect(screen.getByText('http://127.0.0.1:8080')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('website-create-confirm'));

    await waitFor(() => expect(mockCreateWebsite).toHaveBeenCalledTimes(1));
    expect(mockCreateWebsite.mock.calls[0]?.[1]).toEqual({
      primaryDomain: 'new.local',
      protocol: 'http',
      remark: '',
      upstreamHost: '127.0.0.1',
      upstreamPort: 8080,
    });
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        params: { serverId: 'srv-1', siteId: '9' },
        pathname: '/(tabs)/website/[siteId]',
      }),
    );
  });

  it('keeps a created site visible when the id read-back fails', async () => {
    mockFindId.mockResolvedValue(null);
    renderScreen();
    await screen.findByText(t('websites.create.title'));

    fireEvent.changeText(screen.getByTestId('website-create-domain-input'), 'unlocated.local');
    fireEvent.changeText(screen.getByTestId('website-create-host-input'), '127.0.0.1');
    fireEvent.changeText(screen.getByTestId('website-create-port-input'), '8080');
    fireEvent.press(screen.getByTestId('website-create-preview'));
    fireEvent.press(screen.getByTestId('website-create-confirm'));

    expect(await screen.findByTestId('website-create-unlocated')).toBeOnTheScreen();
    expect(screen.getByText(t('websites.create.createdUnlocated'))).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('website-create-go-to-list'));
    expect(mockNavigate).toHaveBeenCalledWith({
      params: { serverId: 'srv-1' },
      pathname: '/(tabs)/website',
    });
  });

  it('treats a throwing id read-back as created, not failed', async () => {
    mockFindId.mockRejectedValue(new Error('read-back down'));
    renderScreen();
    await screen.findByText(t('websites.create.title'));

    fireEvent.changeText(screen.getByTestId('website-create-domain-input'), 'unlocated.local');
    fireEvent.changeText(screen.getByTestId('website-create-host-input'), '127.0.0.1');
    fireEvent.changeText(screen.getByTestId('website-create-port-input'), '8080');
    fireEvent.press(screen.getByTestId('website-create-preview'));
    fireEvent.press(screen.getByTestId('website-create-confirm'));

    expect(await screen.findByTestId('website-create-unlocated')).toBeOnTheScreen();
    expect(screen.getByText(t('websites.create.createdUnlocated'))).toBeOnTheScreen();
  });

  it('binds a selected certificate after creating the site', async () => {
    renderScreen();
    await screen.findByText(t('websites.create.title'));

    fireEvent.changeText(screen.getByTestId('website-create-domain-input'), 'new.local');
    fireEvent.changeText(screen.getByTestId('website-create-host-input'), '127.0.0.1');
    fireEvent.changeText(screen.getByTestId('website-create-port-input'), '8080');
    fireEvent.press(screen.getByTestId('website-create-certificate-trigger'));
    fireEvent.press(
      await screen.findByTestId('website-create-certificate-option-2'),
    );
    fireEvent.press(screen.getByTestId('website-create-preview'));
    fireEvent.press(screen.getByTestId('website-create-confirm'));

    await waitFor(() =>
      expect(mockBindCertificate).toHaveBeenCalledWith(expect.anything(), 9, 2),
    );
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        params: { serverId: 'srv-1', siteId: '9' },
        pathname: '/(tabs)/website/[siteId]',
      }),
    );
  });

  it('keeps the created site visible when certificate binding fails', async () => {
    mockBindCertificate.mockRejectedValue(new Error('bind failed'));
    renderScreen();
    await screen.findByText(t('websites.create.title'));

    fireEvent.changeText(screen.getByTestId('website-create-domain-input'), 'new.local');
    fireEvent.changeText(screen.getByTestId('website-create-host-input'), '127.0.0.1');
    fireEvent.changeText(screen.getByTestId('website-create-port-input'), '8080');
    fireEvent.press(screen.getByTestId('website-create-certificate-trigger'));
    fireEvent.press(
      await screen.findByTestId('website-create-certificate-option-2'),
    );
    fireEvent.press(screen.getByTestId('website-create-preview'));
    fireEvent.press(screen.getByTestId('website-create-confirm'));

    expect(await screen.findByTestId('website-create-partial')).toBeOnTheScreen();
    expect(screen.getByTestId('website-create-go-to-site')).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('maps a duplicate-alias panel error to distinct copy', async () => {
    const { PanelRequestError } = jest.requireActual('@/core/errors/PanelRequestError');
    mockCreateWebsite.mockRejectedValue(
      new PanelRequestError({
        kind: 'business',
        message: 'Internal server error: Alias already exists',
        retryable: true,
      }),
    );
    renderScreen();
    await screen.findByText(t('websites.create.title'));

    fireEvent.changeText(screen.getByTestId('website-create-domain-input'), 'unique.local');
    fireEvent.changeText(screen.getByTestId('website-create-host-input'), '127.0.0.1');
    fireEvent.changeText(screen.getByTestId('website-create-port-input'), '8080');
    fireEvent.press(screen.getByTestId('website-create-preview'));
    fireEvent.press(screen.getByTestId('website-create-confirm'));

    expect(
      await screen.findByTestId('website-create-sheet-error'),
    ).toBeOnTheScreen();
    expect(
      screen.getAllByText(t('websites.create.errors.aliasExists')).length,
    ).toBeGreaterThan(0);
  });
});
