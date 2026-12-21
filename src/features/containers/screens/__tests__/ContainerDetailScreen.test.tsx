// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as containersApi from '../../api/containers';
import type { ContainerDetail } from '../../api/types';
import { ContainerDetailScreen } from '../ContainerDetailScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';
import { getActiveServerId, setActiveServerId } from '@/features/servers/hooks/useActiveServerId';

let mockParams: Record<string, string> = { id: 'web', serverId: 'srv-1', tab: 'info' };
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn().mockResolvedValue(true),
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

jest.mock('../../api/containers', () => ({
  ...jest.requireActual('../../api/containers'),
  fetchContainerDetail: jest.fn(),
  openContainerLogs: jest.fn(),
  operateContainer: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchDetail = containersApi.fetchContainerDetail as jest.Mock;
const mockOpenLogs = containersApi.openContainerLogs as jest.Mock;
const mockOperate = containersApi.operateContainer as jest.Mock;
const mockClipboard = Clipboard.setStringAsync as jest.Mock;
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

function detail(overrides: Partial<ContainerDetail> = {}): ContainerDetail {
  return {
    createdAt: '2026-11-30 19:42:27',
    envs: [
      { key: 'APP_ENV', sensitive: false, value: 'production' },
      { key: 'DB_PASSWORD', sensitive: true, value: 's3cret' },
    ],
    id: 'c1',
    image: 'nginx:alpine',
    isFromCompose: false,
    mounts: [{ mode: 'rw', source: '/srv/web', target: '/usr/share/nginx/html' }],
    name: 'web',
    networks: [{ ip: '172.17.0.2', name: 'bridge' }],
    ports: [{ container: '80', host: '0.0.0.0:8080', protocol: 'tcp' }],
    restartPolicy: 'always',
    runTime: 'Up 37 minutes',
    state: 'running',
    ...overrides,
  };
}

let queryClient: QueryClient;

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });
  queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } });

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <DangerConfirmProvider>
            <ContainerDetailScreen />
          </DangerConfirmProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { id: 'web', serverId: 'srv-1', tab: 'info' };
  mockListServers.mockResolvedValue([record()]);
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({});
  mockFetchDetail.mockResolvedValue(detail());
  mockOperate.mockResolvedValue(undefined);
  mockClipboard.mockResolvedValue(true);
  mockOpenLogs.mockImplementation(async () =>
    (async function* lines() {
      yield 'GET /health 200';
      yield 'ERROR upstream timeout';
    })(),
  );
});

describe('ContainerDetailScreen', () => {
  it('renders info, ports and mounts', async () => {
    renderScreen();

    expect(await screen.findByText('nginx:alpine')).toBeOnTheScreen();
    expect(screen.getByText('/srv/web')).toBeOnTheScreen();
    expect(screen.getByText('/usr/share/nginx/html')).toBeOnTheScreen();
    expect(screen.getByText('rw')).toBeOnTheScreen();
    expect(screen.getByText('bridge')).toBeOnTheScreen();
    expect(screen.getByText('172.17.0.2')).toBeOnTheScreen();
    expect(screen.getByText('80/tcp')).toBeOnTheScreen();
    expect(screen.getByText('always')).toBeOnTheScreen();
  });

  it('masks sensitive env values and reveals them on tap', async () => {
    renderScreen();
    await screen.findByText('APP_ENV');

    expect(screen.queryByText('s3cret')).toBeNull();
    expect(screen.getByText('production')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('container-env-DB_PASSWORD'));

    expect(screen.getByText('s3cret')).toBeOnTheScreen();
  });

  it('streams logs in the logs tab and copies them', async () => {
    renderScreen();
    await screen.findByText('nginx:alpine');

    fireEvent.press(screen.getByText(t('containers.detail.tabs.logs')));

    expect(await screen.findByText('GET /health 200')).toBeOnTheScreen();
    expect(screen.getByText('ERROR upstream timeout')).toBeOnTheScreen();
    expect(mockOpenLogs).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ follow: false, name: 'web', tail: 200 }),
    );

    fireEvent.press(screen.getByText(t('containers.logs.copy')));

    await waitFor(() =>
      expect(mockClipboard).toHaveBeenCalledWith('GET /health 200\nERROR upstream timeout'),
    );
    expect(await screen.findByText(t('containers.logs.copied', { count: 2 }))).toBeOnTheScreen();
  });

  it('stops through confirmation and refetches the detail', async () => {
    setActiveServerId('srv-2');
    mockOpenSession.mockImplementation(async (record) => ({ id: record.id }));
    renderScreen();
    await screen.findByText('nginx:alpine');

    fireEvent.press(screen.getByTestId('container-detail-power'));
    expect(await screen.findByText(t('containers.confirm.stopTitle'))).toBeOnTheScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('danger-confirm-confirm'));
    });

    await waitFor(() => expect(mockOperate).toHaveBeenCalledWith({ id: 'srv-1' }, 'stop', 'web'));
    expect(getActiveServerId()).toBe('srv-2');
    expect(await screen.findByText(t('containers.detail.toast.stopped'))).toBeOnTheScreen();
    await waitFor(() => expect(mockFetchDetail.mock.calls.length).toBeGreaterThan(1));
  });

  it('requires the force checkbox before deleting a running container', async () => {
    renderScreen();
    await screen.findByText('nginx:alpine');

    fireEvent.press(screen.getByTestId('container-detail-delete'));
    expect(await screen.findByText(t('containers.detail.delete.title'))).toBeOnTheScreen();
    expect(screen.getByTestId('danger-confirm-confirm')).toBeDisabled();

    fireEvent.press(screen.getByTestId('danger-confirm-check-force'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('danger-confirm-confirm'));
    });

    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith(expect.anything(), 'remove', 'web'),
    );
    expect(mockBack).toHaveBeenCalled();
  });
});
