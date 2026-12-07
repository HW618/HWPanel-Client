// i18n-allow-cjk-file -- assertions exercise the zh-CN form copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as websiteApi from '../../api/websites';
import type { ProxyRule, WebsiteSummary } from '../../api/types';
import { ProxyRuleScreen } from '../ProxyRuleScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockBack = jest.fn();
const mockParams: Record<string, string> = {
  ruleIndex: '1',
  serverId: 'srv-1',
  siteId: '4',
};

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
  fetchProxyRules: jest.fn(),
  fetchWebsites: jest.fn(),
  updateProxyRule: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchWebsites = websiteApi.fetchWebsites as jest.Mock;
const mockFetchProxyRules = websiteApi.fetchProxyRules as jest.Mock;
const mockUpdateProxyRule = websiteApi.updateProxyRule as jest.Mock;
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

function site(): WebsiteSummary {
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
    type: 'proxy',
  };
}

function rule(overrides: Partial<ProxyRule> = {}): ProxyRule {
  return {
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
    ...overrides,
  };
}

function rootRule(overrides: Partial<ProxyRule> = {}): ProxyRule {
  return rule({
    content: 'location ^~ / { proxy_pass http://127.0.0.1:8080; }',
    filePath: '/opt/1panel/www/sites/blog/proxy/root.conf',
    match: '/',
    name: 'root',
    proxyPass: 'http://127.0.0.1:8080',
    ...overrides,
  });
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
          <ProxyRuleScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams.ruleIndex = '1';
  delete mockParams.ruleName;
  mockListServers.mockResolvedValue([record()]);
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({});
  mockFetchWebsites.mockResolvedValue([site()]);
  mockFetchProxyRules.mockResolvedValue([rootRule(), rule()]);
  mockUpdateProxyRule.mockResolvedValue(undefined);
});

describe('ProxyRuleScreen', () => {
  it('loads the selected rule and saves it with a diff', async () => {
    let reads = 0;
    mockFetchProxyRules.mockImplementation(() => {
      reads += 1;
      return Promise.resolve(
        reads === 1
          ? [rootRule(), rule()]
          : [rootRule(), rule({ proxyPass: 'http://127.0.0.1:9091' })],
      );
    });
    renderScreen();

    expect(await screen.findByDisplayValue('/api')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('http://127.0.0.1:9090')).toBeOnTheScreen();

    fireEvent.changeText(screen.getByTestId('proxy-rule-upstream-input'), 'http://127.0.0.1:9091');
    fireEvent.press(screen.getByTestId('proxy-rule-preview'));

    expect(screen.getByText(t('websites.rule.previewTitle'))).toBeOnTheScreen();
    expect(screen.getByText('http://127.0.0.1:9091')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('proxy-rule-confirm'));

    await waitFor(() => expect(mockUpdateProxyRule).toHaveBeenCalledTimes(1));
    expect(mockUpdateProxyRule.mock.calls[0]?.[1]).toMatchObject({
      match: '/api',
      upstream: 'http://127.0.0.1:9091',
      websiteId: 4,
    });
    expect(await screen.findByText(t('websites.rule.saved'))).toBeOnTheScreen();
  });

  it('warns when the read-back does not match the submitted values', async () => {
    renderScreen();
    await screen.findByDisplayValue('/api');

    fireEvent.changeText(screen.getByTestId('proxy-rule-path-input'), '/v2');
    fireEvent.press(screen.getByTestId('proxy-rule-preview'));
    fireEvent.press(screen.getByTestId('proxy-rule-confirm'));

    expect(await screen.findByText(t('websites.rule.stale'))).toBeOnTheScreen();
  });

  it('rejects a conflicting path before saving', async () => {
    renderScreen();
    await screen.findByDisplayValue('/api');

    fireEvent.changeText(screen.getByTestId('proxy-rule-path-input'), '/');
    fireEvent.press(screen.getByTestId('proxy-rule-preview'));

    expect(
      screen.getByText(t('websites.create.errors.pathConflict', { path: '/' })),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('proxy-rule-sheet')).toBeNull();
    expect(mockUpdateProxyRule).not.toHaveBeenCalled();
  });

  it('shows advanced rules as read-only', async () => {
    mockParams.ruleIndex = '0';
    mockFetchProxyRules.mockResolvedValue([rootRule({ cache: true }), rule()]);
    renderScreen();

    expect(await screen.findByTestId('proxy-rule-readonly')).toBeOnTheScreen();
    expect(screen.queryByTestId('proxy-rule-preview')).toBeNull();
    expect(screen.queryByTestId('proxy-rule-path-input')).toBeNull();
  });

  it('keeps the rule by name when a path edit changes its sort position', async () => {
    mockParams.ruleIndex = '2';
    mockParams.ruleName = 'api';
    let reads = 0;
    mockFetchProxyRules.mockImplementation(() => {
      reads += 1;
      return Promise.resolve(
        reads === 1
          ? [rootRule(), rule({ match: '/a', name: 'alpha' }), rule({ match: '/z', name: 'api' })]
          : [rootRule(), rule({ match: '/a', name: 'alpha' }), rule({ match: '/0', name: 'api' })],
      );
    });

    renderScreen();
    expect(await screen.findByDisplayValue('/z')).toBeOnTheScreen();

    fireEvent.changeText(screen.getByTestId('proxy-rule-path-input'), '/0');
    fireEvent.press(screen.getByTestId('proxy-rule-preview'));
    fireEvent.press(screen.getByTestId('proxy-rule-confirm'));

    await waitFor(() => expect(mockUpdateProxyRule).toHaveBeenCalledTimes(1));
    // Sorted order is now ['/', '/0', '/a']: index 2 is alpha, but the name
    // still resolves to the saved api rule.
    expect(await screen.findByDisplayValue('/0')).toBeOnTheScreen();
    expect(screen.queryByDisplayValue('/a')).toBeNull();
  });

  it('shows a missing-rule state for out-of-range indexes', async () => {
    mockParams.ruleIndex = '9';
    renderScreen();

    expect(await screen.findByText(t('websites.rule.missingTitle'))).toBeOnTheScreen();
  });

  it('goes back from the header', async () => {
    renderScreen();
    await screen.findByDisplayValue('/api');

    fireEvent.press(screen.getByTestId('proxy-rule-back'));

    expect(mockBack).toHaveBeenCalled();
  });
});
