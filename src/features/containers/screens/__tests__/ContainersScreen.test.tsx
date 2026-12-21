// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as composeApi from '../../api/compose';
import * as containersApi from '../../api/containers';
import type { ComposeSummary, ContainerSummary } from '../../api/types';
import { ContainersScreen } from '../ContainersScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';
import { setActiveServerId } from '@/features/servers/hooks/useActiveServerId';

const mockNavigate = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ serverId: 'srv-1' }),
  useRouter: () => ({
    back: jest.fn(),
    navigate: mockNavigate,
    push: mockPush,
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

jest.mock('../../api/containers', () => ({
  ...jest.requireActual('../../api/containers'),
  fetchContainers: jest.fn(),
  fetchContainerStatus: jest.fn(),
  operateContainer: jest.fn(),
}));

jest.mock('../../api/compose', () => ({
  ...jest.requireActual('../../api/compose'),
  fetchComposeList: jest.fn(),
  operateCompose: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchContainers = containersApi.fetchContainers as jest.Mock;
const mockFetchStatus = containersApi.fetchContainerStatus as jest.Mock;
const mockOperate = containersApi.operateContainer as jest.Mock;
const mockFetchCompose = composeApi.fetchComposeList as jest.Mock;
const mockOperateCompose = composeApi.operateCompose as jest.Mock;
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

function container(overrides: Partial<ContainerSummary> = {}): ContainerSummary {
  return {
    createdAt: '2026-11-30 19:42:27',
    id: 'c1',
    image: 'nginx:alpine',
    isFromCompose: false,
    name: 'web',
    ports: [{ container: '80', host: '0.0.0.0:8080', protocol: 'tcp' }],
    runTime: 'Up 37 minutes',
    state: 'running',
    ...overrides,
  };
}

function project(): ComposeSummary {
  return {
    configFile: '/opt/1panel/docker/compose/demo/docker-compose.yml',
    containers: [{ name: 'demo-api', state: 'running' }],
    name: 'demo',
    path: '/opt/1panel/docker/compose/demo/docker-compose.yml',
    paths: ['/opt/1panel/docker/compose/demo/docker-compose.yml'],
    running: 1,
    total: 2,
    updatedAt: '2026-11-30 19:43:15',
    env: '',
    workdir: '/opt/1panel/docker/compose/demo',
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
            <ContainersScreen />
          </DangerConfirmProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  setActiveServerId('srv-1');
  mockListServers.mockResolvedValue([record()]);
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({});
  mockFetchContainers.mockResolvedValue([
    container(),
    container({ id: 'c2', name: 'worker', state: 'exited' }),
  ]);
  mockFetchStatus.mockResolvedValue({ abnormal: 0, all: 2, running: 1, stopped: 1 });
  mockFetchCompose.mockResolvedValue([project()]);
  mockOperate.mockResolvedValue(undefined);
  mockOperateCompose.mockResolvedValue(undefined);
});

describe('ContainersScreen', () => {
  it('sends the confirmed operation to the selected panel, not the tab’s retained route', async () => {
    const other = { ...record(), id: 'srv-2', isDefault: false, name: 'Other' };
    mockListServers.mockResolvedValue([record(), other]);
    mockGetServer.mockImplementation(async (id) => (id === other.id ? other : record()));
    mockOpenSession.mockImplementation(async (record) => ({ id: record.id }));
    mockFetchContainers.mockImplementation(async ({ id }) => [container({ name: `web-${id}` })]);
    renderScreen();
    await screen.findByText('web-srv-1');
    fireEvent.press(screen.getByTestId('pill-server-switch'));
    fireEvent.press(await screen.findByText('Other'));
    await screen.findByTestId('container-card-web-srv-2');
    fireEvent.press(screen.getByTestId('container-card-web-srv-2-actions'));
    fireEvent.press(await screen.findByTestId('container-action-stop'));
    fireEvent.press(await screen.findByTestId('danger-confirm-confirm'));
    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith({ id: 'srv-2' }, 'stop', 'web-srv-2'),
    );
  });

  it('renders containers with counts', async () => {
    renderScreen();

    expect(await screen.findByText('web')).toBeOnTheScreen();
    expect(screen.getByText('worker')).toBeOnTheScreen();
    expect(screen.getByText(t('containers.counts', { running: 1, total: 2 }))).toBeOnTheScreen();
  });

  it('filters by the running chip', async () => {
    renderScreen();
    await screen.findByText('web');

    fireEvent.press(screen.getByTestId('containers-filter-running'));

    expect(screen.getByText('web')).toBeOnTheScreen();
    expect(screen.queryByText('worker')).toBeNull();
  });

  it('filters by keyword against name and image', async () => {
    renderScreen();
    await screen.findByText('web');

    fireEvent.changeText(screen.getByPlaceholderText(t('containers.searchPlaceholder')), 'nginx');

    expect(screen.getByText('web')).toBeOnTheScreen();
    expect(screen.getByText('worker')).toBeOnTheScreen();

    fireEvent.changeText(screen.getByPlaceholderText(t('containers.searchPlaceholder')), 'work');

    expect(screen.queryByText('web')).toBeNull();
    expect(screen.getByText('worker')).toBeOnTheScreen();
  });

  it('switches to the compose segment', async () => {
    renderScreen();
    await screen.findByText('web');

    await waitFor(() =>
      expect(
        screen.getByText(t('containers.tabs.composeWithCount', { count: 1 })),
      ).toBeOnTheScreen(),
    );
    fireEvent.press(screen.getByText(t('containers.tabs.composeWithCount', { count: 1 })));

    expect(await screen.findByText('demo')).toBeOnTheScreen();
    expect(
      screen.getByText(t('containers.compose.count', { running: 1, total: 2 })),
    ).toBeOnTheScreen();
    expect(screen.queryByText('worker')).toBeNull();
  });

  it('stops a running container through confirmation and refreshes', async () => {
    renderScreen();
    await screen.findByText('web');

    fireEvent.press(screen.getByTestId('container-card-web-actions'));
    fireEvent.press(await screen.findByTestId('container-action-stop'));

    expect(await screen.findByText(t('containers.confirm.stopTitle'))).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('danger-confirm-confirm'));

    await waitFor(() => expect(mockOperate).toHaveBeenCalledWith(expect.anything(), 'stop', 'web'));
    expect(await screen.findByText(t('containers.detail.toast.stopped'))).toBeOnTheScreen();
    await waitFor(() => expect(mockFetchContainers).toHaveBeenCalledTimes(2));
  });

  it('requires the force checkbox before deleting a running container', async () => {
    renderScreen();
    await screen.findByText('web');

    fireEvent.press(screen.getByTestId('container-card-web-actions'));
    fireEvent.press(await screen.findByTestId('container-action-remove'));

    expect(await screen.findByText(t('containers.detail.delete.title'))).toBeOnTheScreen();
    expect(screen.getByTestId('danger-confirm-confirm')).toBeDisabled();

    fireEvent.press(screen.getByTestId('danger-confirm-check-force'));
    fireEvent.press(screen.getByTestId('danger-confirm-confirm'));

    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith(expect.anything(), 'remove', 'web'),
    );
  });

  it('keeps destructive actions inside the per-container action menu', async () => {
    renderScreen();
    await screen.findByText('web');

    expect(screen.queryByText(t('containers.detail.actions.stop'))).toBeNull();
    expect(screen.queryByText(t('containers.detail.actions.delete'))).toBeNull();

    fireEvent.press(screen.getByTestId('container-card-web-actions'));

    expect(await screen.findByTestId('container-actions-sheet')).toBeOnTheScreen();
    expect(screen.getByTestId('container-action-stop')).toBeOnTheScreen();
    expect(screen.getByTestId('container-action-restart')).toBeOnTheScreen();
    expect(screen.getByTestId('container-action-logs')).toBeOnTheScreen();
    expect(screen.getByTestId('container-action-remove')).toBeOnTheScreen();
  });

  it('opens the container detail route', async () => {
    renderScreen();
    await screen.findByText('web');

    fireEvent.press(screen.getByText('web'));

    expect(mockPush).toHaveBeenCalledWith({
      params: { id: 'web', kind: 'container', serverId: 'srv-1' },
      pathname: '/(tabs)/containers/[kind]/[id]',
    });
  });

  it('keeps compose actions inside the per-project menu', async () => {
    renderScreen();
    await screen.findByText('web');

    fireEvent.press(screen.getByTestId('containers-segment-compose'));
    expect(await screen.findByText('demo')).toBeOnTheScreen();
    expect(screen.queryByText(t('containers.compose.actions.restart'))).toBeNull();

    fireEvent.press(screen.getByTestId('compose-card-demo-actions'));
    expect(await screen.findByTestId('compose-actions-sheet')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('compose-action-restart'));
    fireEvent.press(await screen.findByTestId('danger-confirm-confirm'));

    await waitFor(() =>
      expect(mockOperateCompose).toHaveBeenCalledWith(expect.anything(), {
        name: 'demo',
        operation: 'restart',
        path: '/opt/1panel/docker/compose/demo/docker-compose.yml',
        withFile: true,
      }),
    );
  });

  it('opens the YAML editor from the compose menu', async () => {
    renderScreen();
    await screen.findByText('web');

    fireEvent.press(screen.getByTestId('containers-segment-compose'));
    expect(await screen.findByText('demo')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('compose-card-demo-actions'));
    fireEvent.press(await screen.findByTestId('compose-action-edit-yaml'));

    expect(mockPush).toHaveBeenCalledWith({
      params: { id: 'demo', kind: 'compose', serverId: 'srv-1', tab: 'yaml' },
      pathname: '/(tabs)/containers/[kind]/[id]',
    });
  });
});
