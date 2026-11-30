// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as composeApi from '../../api/compose';
import type { ComposeSummary } from '../../api/types';
import { ComposeDetailScreen } from '../ComposeDetailScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: 'demo', serverId: 'srv-1' }),
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/features/servers/api/serverRegistry', () => ({
  SERVERS_QUERY_KEY: ['servers', 'list'],
  getServer: jest.fn(),
  listServers: jest.fn(),
}));

jest.mock('@/features/servers/api/session', () => ({
  openServerSession: jest.fn(),
}));

jest.mock('../../api/compose', () => ({
  ...jest.requireActual('../../api/compose'),
  fetchComposeList: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchCompose = composeApi.fetchComposeList as jest.Mock;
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
    panelVersion: 'v2.5.1',
  };
}

const project: ComposeSummary = {
  configFile: '/opt/1panel/docker/compose/demo/docker-compose.yml',
  containers: [
    { name: 'demo-api', state: 'running' },
    { name: 'demo-cache', state: 'exited' },
  ],
  name: 'demo',
  path: '/opt/1panel/docker/compose/demo/docker-compose.yml',
  paths: ['/opt/1panel/docker/compose/demo/docker-compose.yml'],
  running: 1,
  total: 2,
  updatedAt: '2026-11-30 19:43:15',
  workdir: '/opt/1panel/docker/compose/demo',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockListServers.mockResolvedValue([record()]);
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({});
  mockFetchCompose.mockResolvedValue([project]);
});

describe('ComposeDetailScreen', () => {
  it('renders the project summary, files and services', async () => {
    useThemeStore.setState({ mode: 'light' });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: 0, retry: false } },
    });

    render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <ComposeDetailScreen />
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    expect(await screen.findByText('demo')).toBeOnTheScreen();
    expect(screen.getByText('/opt/1panel/docker/compose/demo')).toBeOnTheScreen();
    expect(
      screen.getByText('/opt/1panel/docker/compose/demo/docker-compose.yml'),
    ).toBeOnTheScreen();
    expect(screen.getByText('demo-api')).toBeOnTheScreen();
    expect(screen.getByText('demo-cache')).toBeOnTheScreen();
    expect(
      screen.getByText(t('containers.compose.count', { running: 1, total: 2 })),
    ).toBeOnTheScreen();
  });
});
