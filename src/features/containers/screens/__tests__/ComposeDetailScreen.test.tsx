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

import * as composeApi from '../../api/compose';
import type { ComposeSummary } from '../../api/types';
import { ComposeDetailScreen } from '../ComposeDetailScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: 'demo', serverId: 'srv-1' }),
  useRouter: () => ({ back: mockBack, push: mockPush, replace: jest.fn() }),
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn().mockResolvedValue(true),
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
  fetchComposeYaml: jest.fn(),
  openComposeLogs: jest.fn(),
  operateCompose: jest.fn(),
  saveComposeYaml: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchCompose = composeApi.fetchComposeList as jest.Mock;
const mockFetchYaml = composeApi.fetchComposeYaml as jest.Mock;
const mockOpenLogs = composeApi.openComposeLogs as jest.Mock;
const mockOperate = composeApi.operateCompose as jest.Mock;
const mockSave = composeApi.saveComposeYaml as jest.Mock;
const mockClipboard = Clipboard.setStringAsync as jest.Mock;
const t = i18n.t.bind(i18n);

const YAML = 'services:\n  demo-api:\n    image: nginx:alpine\n';
const YAML_EDITED = 'services:\n  demo-api:\n    image: nginx:1.27\n';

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
            <ComposeDetailScreen />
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
  mockFetchCompose.mockResolvedValue([project]);
  mockFetchYaml.mockResolvedValue(YAML);
  mockSave.mockResolvedValue(undefined);
  mockOperate.mockResolvedValue(undefined);
  mockClipboard.mockResolvedValue(true);
  mockOpenLogs.mockImplementation(async () =>
    (async function* lines() {
      yield 'compose: demo-api started';
      yield 'compose: demo-cache exited';
    })(),
  );
});

async function openYamlTab() {
  renderScreen();
  await screen.findByText('demo');
  fireEvent.press(screen.getByText(t('containers.compose.tabs.yaml')));
  await screen.findByTestId('compose-yaml-editor');
}

describe('ComposeDetailScreen', () => {
  it('renders the project summary and services with child navigation', async () => {
    renderScreen();

    expect(await screen.findByText('demo')).toBeOnTheScreen();
    expect(screen.getByText('/opt/1panel/docker/compose/demo')).toBeOnTheScreen();
    expect(screen.getByText('demo-api')).toBeOnTheScreen();
    expect(screen.getByText('demo-cache')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('compose-service-demo-api'));

    expect(mockPush).toHaveBeenCalledWith({
      params: { id: 'demo-api', kind: 'container', serverId: 'srv-1' },
      pathname: '/(tabs)/containers/[kind]/[id]',
    });
  });

  it('loads the YAML and blocks an invalid document', async () => {
    await openYamlTab();

    expect(screen.getByDisplayValue(YAML)).toBeOnTheScreen();

    fireEvent.changeText(screen.getByTestId('compose-yaml-editor'), 'services:\n  demo: [\n');

    expect(await screen.findByText(/语法错误/)).toBeOnTheScreen();
    expect(screen.getByTestId('compose-yaml-save')).toBeDisabled();
    expect(screen.getByTestId('compose-yaml-save-rebuild')).toBeDisabled();
  });

  it('warns about tab indentation without hiding the parser error', async () => {
    await openYamlTab();

    fireEvent.changeText(screen.getByTestId('compose-yaml-editor'), 'services:\n\tdemo:\n');

    expect(await screen.findByText(/Tab 缩进/)).toBeOnTheScreen();
    expect(screen.getByTestId('compose-yaml-save')).toBeDisabled();
  });

  it('saves edited YAML', async () => {
    await openYamlTab();

    fireEvent.changeText(screen.getByTestId('compose-yaml-editor'), YAML_EDITED);
    fireEvent.press(screen.getByTestId('compose-yaml-save'));

    await waitFor(() =>
      expect(mockSave).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          content: YAML_EDITED,
          name: 'demo',
          paths: ['/opt/1panel/docker/compose/demo/docker-compose.yml'],
        }),
      ),
    );
    expect(await screen.findByText(t('containers.compose.toast.saved'))).toBeOnTheScreen();
  });

  it('saves and rebuilds after confirmation', async () => {
    await openYamlTab();

    fireEvent.changeText(screen.getByTestId('compose-yaml-editor'), YAML_EDITED);
    fireEvent.press(screen.getByTestId('compose-yaml-save-rebuild'));

    expect(await screen.findByText(t('containers.compose.confirm.rebuildTitle'))).toBeOnTheScreen();
    await act(async () => {
      fireEvent.press(screen.getByTestId('danger-confirm-confirm'));
    });

    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ operation: 'rebuild' }),
      ),
    );
    expect(await screen.findByText(t('containers.compose.toast.rebuilt'))).toBeOnTheScreen();
  });

  it('starts the project through confirmation', async () => {
    renderScreen();
    await screen.findByText('demo');

    fireEvent.press(screen.getByTestId('compose-action-start'));
    expect(await screen.findByText(t('containers.compose.confirm.startTitle'))).toBeOnTheScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('danger-confirm-confirm'));
    });

    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ operation: 'start' }),
      ),
    );
    expect(await screen.findByText(t('containers.compose.toast.started'))).toBeOnTheScreen();
  });

  it('deletes the compose project and leaves the screen', async () => {
    renderScreen();
    await screen.findByText('demo');

    fireEvent.press(screen.getByTestId('compose-action-delete'));
    expect(await screen.findByText(t('containers.compose.confirm.deleteTitle'))).toBeOnTheScreen();
    await act(async () => {
      fireEvent.press(screen.getByTestId('danger-confirm-confirm'));
    });

    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ operation: 'delete' }),
      ),
    );
    expect(mockBack).toHaveBeenCalled();
  });

  it('streams and copies compose logs', async () => {
    renderScreen();
    await screen.findByText('demo');

    fireEvent.press(screen.getByText(t('containers.compose.tabs.logs')));

    expect(await screen.findByText('compose: demo-api started')).toBeOnTheScreen();
    expect(mockOpenLogs).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        follow: false,
        path: '/opt/1panel/docker/compose/demo/docker-compose.yml',
        tail: 200,
      }),
    );

    fireEvent.press(screen.getByText(t('containers.logs.copy')));

    await waitFor(() =>
      expect(mockClipboard).toHaveBeenCalledWith(
        'compose: demo-api started\ncompose: demo-cache exited',
      ),
    );
  });
});
