// i18n-allow-cjk-file -- assertions exercise the zh-CN form copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';
import { DangerConfirmProvider } from '@/core/ui';

import * as websiteApi from '../../api/websites';
import type { WebsiteDetail, WebsiteSummary } from '../../api/types';
import { WebsiteManagementScreen } from '../WebsiteManagementScreen';

const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ serverId: 'srv-1' }),
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/features/servers/hooks/useServerSession', () => ({
  useServerSession: () => ({
    session: {},
    sessionQuery: { error: null },
  }),
}));

jest.mock('../../api/websites', () => ({
  ...jest.requireActual('../../api/websites'),
  createWebsite: jest.fn(),
  deleteWebsite: jest.fn(),
  deleteWebsiteSsl: jest.fn(),
  fetchWebsiteDetail: jest.fn(),
  fetchWebsiteGroups: jest.fn(),
  fetchWebsites: jest.fn(),
  fetchWebsiteSslList: jest.fn(),
  operateWebsite: jest.fn(),
  updateWebsite: jest.fn(),
  updateWebsiteSslAutoRenew: jest.fn(),
  uploadWebsiteSsl: jest.fn(),
}));

const mockCreate = websiteApi.createWebsite as jest.Mock;
const mockFetchDetail = websiteApi.fetchWebsiteDetail as jest.Mock;
const mockFetchGroups = websiteApi.fetchWebsiteGroups as jest.Mock;
const mockFetchSites = websiteApi.fetchWebsites as jest.Mock;
const mockFetchCertificates = websiteApi.fetchWebsiteSslList as jest.Mock;
const mockUpdate = websiteApi.updateWebsite as jest.Mock;
const t = i18n.t.bind(i18n);

function site(overrides: Partial<WebsiteSummary> = {}): WebsiteSummary {
  return {
    alias: 'blog',
    appName: '',
    favorite: true,
    id: 4,
    primaryDomain: 'blog.example.com',
    remark: 'ops',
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

function detail(overrides: Partial<WebsiteDetail> = {}): WebsiteDetail {
  return {
    alias: 'blog',
    appName: '',
    favorite: true,
    id: 4,
    primaryDomain: 'blog.example.com',
    protocol: 'HTTP',
    proxy: '',
    proxyType: '',
    remark: 'ops',
    runtimeName: '',
    runtimeType: '',
    siteDir: '/opt/1panel/www/sites/blog/index',
    sitePath: '/opt/1panel/www/sites/blog',
    status: 'Running',
    type: 'static',
    websiteGroupId: 7,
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
            <WebsiteManagementScreen />
          </DangerConfirmProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCreate.mockResolvedValue(undefined);
  mockUpdate.mockResolvedValue(undefined);
  mockFetchDetail.mockResolvedValue(detail());
  mockFetchGroups.mockResolvedValue([
    { id: 2, isDefault: true, name: '默认分组' },
    { id: 7, isDefault: false, name: '生产' },
  ]);
  mockFetchSites.mockResolvedValue([site()]);
  mockFetchCertificates.mockResolvedValue([
    {
      autoRenew: false,
      daysLeft: 30,
      description: '',
      domains: 'blog.example.com',
      expireDate: '2027-01-01T00:00:00.000Z',
      id: 9,
      keyType: 'RSA2048',
      primaryDomain: 'blog.example.com',
      provider: 'manual',
      startDate: '2026-12-01T00:00:00.000Z',
      status: 'ready',
    },
  ]);
});

describe('WebsiteManagementScreen', () => {
  it('creates a static website through the official fields', async () => {
    renderScreen();

    await screen.findByText('blog.example.com');
    fireEvent.press(screen.getByTestId('website-create'));
    fireEvent.changeText(screen.getByTestId('website-manage-alias-input'), 'docs');
    fireEvent.changeText(screen.getByTestId('website-manage-domain-input'), 'docs.example.com');
    fireEvent.press(screen.getByTestId('website-manage-save'));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        alias: 'docs',
        domain: 'docs.example.com',
        type: 'static',
        websiteGroupId: 2,
      }),
    );
  });

  it('preserves favorite state and group when editing a website', async () => {
    renderScreen();

    await screen.findByText('blog.example.com');
    fireEvent.press(screen.getByTestId('website-edit-4'));
    await waitFor(() => expect(mockFetchDetail).toHaveBeenCalledWith(expect.anything(), 4));
    fireEvent.press(screen.getByTestId('website-manage-save'));

    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        favorite: true,
        id: 4,
        websiteGroupId: 7,
      }),
    );
  });

  it('shows certificate management without the unsupported domain field', async () => {
    renderScreen();

    await screen.findByText('blog.example.com');
    fireEvent.press(screen.getByTestId('website-management-tabs-certificates'));
    fireEvent.press(await screen.findByTestId('website-certificate-upload'));

    expect(screen.getByText(t('websites.manage.certificatePem'))).toBeOnTheScreen();
    expect(screen.getByText(t('websites.manage.privateKeyPem'))).toBeOnTheScreen();
    expect(screen.queryByTestId('certificate-domain')).toBeNull();
    expect(screen.getByText(t('websites.manage.autoRenewUnavailable'))).toBeOnTheScreen();
  });
});
