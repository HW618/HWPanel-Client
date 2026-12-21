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
import { DomainsScreen } from '../DomainsScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockParams = { serverId: 'srv-1', siteId: '4' };

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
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
  addWebsiteDomain: jest.fn(),
  deleteWebsiteDomain: jest.fn(),
  fetchHttpsConfig: jest.fn(),
  fetchWebsiteDetail: jest.fn(),
  fetchWebsiteDomainEntries: jest.fn(),
  fetchWebsites: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchWebsites = websiteApi.fetchWebsites as jest.Mock;
const mockFetchDetail = websiteApi.fetchWebsiteDetail as jest.Mock;
const mockFetchDomains = websiteApi.fetchWebsiteDomainEntries as jest.Mock;
const mockFetchHttps = websiteApi.fetchHttpsConfig as jest.Mock;
const mockAdd = websiteApi.addWebsiteDomain as jest.Mock;
const mockDelete = websiteApi.deleteWebsiteDomain as jest.Mock;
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

const SITE = {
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
};

function entry(id: number, domain: string) {
  return { domain, id, port: 80, ssl: false };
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
            <DomainsScreen />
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
  mockFetchWebsites.mockResolvedValue([SITE]);
  mockFetchDetail.mockResolvedValue({
    ...SITE,
    protocol: 'HTTP',
    proxy: 'http://127.0.0.1:8080',
    proxyType: 'tcp',
    siteDir: '',
  });
  mockFetchDomains.mockResolvedValue([
    entry(4, 'blog.example.com'),
    entry(5, 'www.example.com'),
  ]);
  mockFetchHttps.mockResolvedValue({
    certificate: {
      autoRenew: false,
      daysLeft: 12,
      description: '',
      domains: ['blog.example.com'],
      expireDate: '2026-12-12T00:00:00.000Z',
      id: 2,
      organization: 'LE',
      primaryDomain: 'blog.example.com',
      provider: 'manual',
      startDate: '2026-09-12T00:00:00.000Z',
      status: 'ready',
      type: 'dv',
    },
    certificateId: 2,
    enable: true,
    httpConfig: 'HTTPToHTTPS',
    httpsPort: '443',
  });
  mockAdd.mockResolvedValue(undefined);
  mockDelete.mockResolvedValue(undefined);
});

describe('DomainsScreen', () => {
  it('locks the primary domain and shows certificate coverage', async () => {
    renderScreen();
    await screen.findByTestId('domain-row-5');

    expect(screen.getByText(t('websites.domains.primary'))).toBeOnTheScreen();
    expect(screen.getByText(t('websites.domains.covered'))).toBeOnTheScreen();
    expect(screen.getByText(t('websites.domains.uncovered'))).toBeOnTheScreen();
    expect(screen.queryByTestId('domain-delete-4')).toBeNull();
    expect(screen.getByTestId('domain-delete-5')).toBeOnTheScreen();
  });

  it('validates and adds an additional domain, then reads back', async () => {
    let reads = 0;
    mockFetchDomains.mockImplementation(() => {
      reads += 1;
      return Promise.resolve(
        reads === 1
          ? [entry(4, 'blog.example.com'), entry(5, 'www.example.com')]
          : [entry(4, 'blog.example.com'), entry(5, 'www.example.com'), entry(6, 'cn.example.com')],
      );
    });
    renderScreen();
    await screen.findByTestId('domain-row-5');

    fireEvent.changeText(screen.getByTestId('domain-add-input'), 'CN.Example.com');
    fireEvent.press(screen.getByTestId('domain-add-submit'));

    await waitFor(() =>
      expect(mockAdd).toHaveBeenCalledWith(expect.anything(), 4, 'CN.Example.com'),
    );
    expect(await screen.findByText(t('websites.domains.addedToast'))).toBeOnTheScreen();
    expect(await screen.findByTestId('domain-row-6')).toBeOnTheScreen();
    expect(screen.getAllByText('cn.example.com').length).toBeGreaterThan(0);
  });

  it('rejects duplicates and malformed additions without calling the panel', async () => {
    renderScreen();
    await screen.findByTestId('domain-row-5');

    fireEvent.changeText(screen.getByTestId('domain-add-input'), 'www.example.com');
    fireEvent.press(screen.getByTestId('domain-add-submit'));
    expect(
      screen.getByText(
        t('websites.domains.errors.duplicate', { domain: 'www.example.com' }),
      ),
    ).toBeOnTheScreen();

    fireEvent.changeText(screen.getByTestId('domain-add-input'), 'bad domain');
    fireEvent.press(screen.getByTestId('domain-add-submit'));
    expect(screen.getByText(t('websites.domains.errors.format'))).toBeOnTheScreen();
    expect(mockAdd).not.toHaveBeenCalled();
  });

  it('deletes an additional domain only after confirmation', async () => {
    let reads = 0;
    mockFetchDomains.mockImplementation(() => {
      reads += 1;
      return Promise.resolve(
        reads === 1 ? [entry(4, 'blog.example.com'), entry(5, 'www.example.com')] : [entry(4, 'blog.example.com')],
      );
    });
    renderScreen();
    await screen.findByTestId('domain-row-5');

    fireEvent.press(screen.getByTestId('domain-delete-5'));

    expect(
      await screen.findByText(
        t('websites.domains.deleteTitle', { domain: 'www.example.com' }),
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText(t('websites.domains.deleteBody'))).toBeOnTheScreen();
    expect(mockDelete).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('danger-confirm-confirm'));

    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(expect.anything(), 5));
    expect(await screen.findByText(t('websites.domains.deletedToast'))).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByTestId('domain-row-5')).toBeNull());
  });

  it('protects the primary row from the site detail even when the list fails', async () => {
    mockFetchWebsites.mockRejectedValue(new Error('list failed'));
    renderScreen();
    await screen.findByTestId('domain-row-5');

    expect(screen.queryByTestId('domain-delete-4')).toBeNull();
    expect(screen.getByTestId('domain-delete-5')).toBeOnTheScreen();
  });

  it('pauses every delete when the primary domain cannot be confirmed', async () => {
    mockFetchDetail.mockRejectedValue(new Error('detail failed'));
    renderScreen();
    await screen.findByTestId('domain-row-5');

    expect(
      await screen.findByText(t('websites.domains.primaryUnknownBody')),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('domain-delete-4')).toBeNull();
    expect(screen.queryByTestId('domain-delete-5')).toBeNull();
  });
});
