// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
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
const mockNavigationDispatch = jest.fn();
const mockPreventRemove = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: 'demo', serverId: 'srv-1' }),
  useNavigation: () => ({ dispatch: mockNavigationDispatch }),
  useRouter: () => ({ back: mockBack, push: mockPush, replace: jest.fn() }),
}));

jest.mock('@react-navigation/native', () => ({
  usePreventRemove: (prevent: boolean, callback: unknown) => mockPreventRemove(prevent, callback),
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
const YAML_SAVED = 'services:\n  demo-api:\n    image: nginx:1.27-alpine\n';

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
  env: '',
  workdir: '/opt/1panel/docker/compose/demo',
};

function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } });
}

function renderScreen(queryClient: QueryClient = makeQueryClient()) {
  useThemeStore.setState({ mode: 'light' });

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
          env: '',
          name: 'demo',
          paths: ['/opt/1panel/docker/compose/demo/docker-compose.yml'],
        }),
      ),
    );
    expect(await screen.findByText(t('containers.compose.toast.saved'))).toBeOnTheScreen();
    // The submitted content stays in the editor; the file is not read back
    // while the panel's async update task may still be writing it.
    expect(screen.getByDisplayValue(YAML_EDITED)).toBeOnTheScreen();
    expect(screen.queryByText(t('containers.compose.yaml.unsaved'))).toBeNull();
  });

  it('re-reads the YAML from the panel when refresh is pressed', async () => {
    await openYamlTab();

    mockFetchYaml.mockResolvedValue(YAML_SAVED);
    fireEvent.press(screen.getByTestId('compose-detail-refresh'));

    await waitFor(() => expect(screen.getByDisplayValue(YAML_SAVED)).toBeOnTheScreen());
  });

  it('re-reads the YAML when the screen is opened again', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity, retry: false } },
    });
    const first = renderScreen(queryClient);
    await screen.findByText('demo');
    fireEvent.press(screen.getByText(t('containers.compose.tabs.yaml')));
    expect(await screen.findByDisplayValue(YAML)).toBeOnTheScreen();
    first.unmount();

    mockFetchYaml.mockResolvedValue(YAML_SAVED);
    renderScreen(queryClient);
    await screen.findByText('demo');
    fireEvent.press(screen.getByText(t('containers.compose.tabs.yaml')));

    await waitFor(() => expect(screen.getByDisplayValue(YAML_SAVED)).toBeOnTheScreen());
  });

  it('discards edits on refresh even when the file on disk is unchanged', async () => {
    await openYamlTab();

    fireEvent.changeText(screen.getByTestId('compose-yaml-editor'), YAML_EDITED);
    expect(screen.getByText(t('containers.compose.yaml.unsaved'))).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('compose-detail-refresh'));
    expect(await screen.findByText(t('containers.compose.confirm.discardTitle'))).toBeOnTheScreen();
    await act(async () => {
      fireEvent.press(screen.getByTestId('danger-confirm-confirm'));
    });

    await waitFor(() =>
      expect(screen.queryByText(t('containers.compose.yaml.unsaved'))).toBeNull(),
    );
    expect(screen.getByDisplayValue(YAML)).toBeOnTheScreen();
  });

  it('keeps unsaved edits when switching tabs', async () => {
    await openYamlTab();

    fireEvent.changeText(screen.getByTestId('compose-yaml-editor'), YAML_EDITED);
    fireEvent.press(screen.getByText(t('containers.compose.tabs.services')));
    fireEvent.press(screen.getByText(t('containers.compose.tabs.yaml')));

    expect(await screen.findByDisplayValue(YAML_EDITED)).toBeOnTheScreen();
    expect(screen.getByText(t('containers.compose.yaml.unsaved'))).toBeOnTheScreen();
    // The query stays active across tabs, so switching back must not re-read
    // (and possibly clobber) the draft.
    expect(mockFetchYaml).toHaveBeenCalledTimes(1);
  });

  it('locks the editor while a save is in flight', async () => {
    await openYamlTab();

    let resolveSave: () => void = () => {};
    mockSave.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve;
        }),
    );

    fireEvent.changeText(screen.getByTestId('compose-yaml-editor'), YAML_EDITED);
    fireEvent.press(screen.getByTestId('compose-yaml-save'));

    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(screen.getByTestId('compose-yaml-editor')).toHaveProp('editable', false);

    await act(async () => {
      resolveSave();
    });
    await waitFor(() =>
      expect(screen.getByTestId('compose-yaml-editor')).toHaveProp('editable', true),
    );
  });

  it('saves the edited override file while keeping every project file in path', async () => {
    const overridePath = '/opt/1panel/docker/compose/demo/docker-compose.override.yml';
    const multi: ComposeSummary = {
      ...project,
      paths: [project.path, overridePath],
    };
    mockFetchCompose.mockResolvedValue([multi]);

    await openYamlTab();

    await act(async () => {
      fireEvent.press(screen.getByTestId(`compose-yaml-files-${overridePath}`));
    });
    expect(await screen.findByDisplayValue(YAML)).toBeOnTheScreen();

    fireEvent.changeText(screen.getByTestId('compose-yaml-editor'), YAML_EDITED);
    fireEvent.press(screen.getByTestId('compose-yaml-save'));

    await waitFor(() =>
      expect(mockSave).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          detailPath: overridePath,
          paths: [project.path, overridePath],
        }),
      ),
    );
    // Let the save's cache seed and list refetch settle inside act.
    await act(async () => {});
  });

  it('shows an empty state instead of a permanent skeleton when there are no files', async () => {
    mockFetchCompose.mockResolvedValue([{ ...project, paths: [] }]);

    renderScreen();
    await screen.findByText('demo');
    fireEvent.press(screen.getByText(t('containers.compose.tabs.yaml')));

    expect(await screen.findByTestId('compose-yaml-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('compose-yaml-editor')).toBeNull();
    expect(mockFetchYaml).not.toHaveBeenCalled();
  });

  it('shows the panel error in the error bar instead of a toast', async () => {
    await openYamlTab();

    mockSave.mockRejectedValue(
      new PanelRequestError({
        kind: 'business',
        message: 'YAML 校验失败：services 不能为空',
        retryable: false,
      }),
    );
    fireEvent.changeText(screen.getByTestId('compose-yaml-editor'), YAML_EDITED);
    fireEvent.press(screen.getByTestId('compose-yaml-save'));

    expect(await screen.findByTestId('compose-error-bar')).toHaveTextContent(
      'YAML 校验失败：services 不能为空',
    );
    expect(screen.queryByText(t('containers.compose.toast.saved'))).toBeNull();
  });

  it('confirms before leaving through the system back gesture', async () => {
    await openYamlTab();

    fireEvent.changeText(screen.getByTestId('compose-yaml-editor'), YAML_EDITED);
    const calls = mockPreventRemove.mock.calls;
    const [prevent, onPrevented] = calls[calls.length - 1] as [
      boolean,
      (event: { data: { action: { type: string } } }) => void,
    ];
    expect(prevent).toBe(true);

    const action = { type: 'GO_BACK' };
    await act(async () => {
      onPrevented({ data: { action } });
    });
    expect(await screen.findByText(t('containers.compose.confirm.discardTitle'))).toBeOnTheScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('danger-confirm-confirm'));
    });
    expect(mockNavigationDispatch).toHaveBeenCalledWith(action);
    expect(mockBack).not.toHaveBeenCalled();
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
      expect(mockSave).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ content: YAML_EDITED, forcePull: true }),
      ),
    );
    // `compose/update` already runs `compose up`; a second operate call would
    // race it and make the panel roll the YAML back on failure.
    expect(mockOperate).not.toHaveBeenCalled();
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

  it('operates with every project file in the path', async () => {
    const overridePath = '/opt/1panel/docker/compose/demo/docker-compose.override.yml';
    mockFetchCompose.mockResolvedValue([{ ...project, paths: [project.path, overridePath] }]);

    renderScreen();
    await screen.findByText('demo');
    fireEvent.press(screen.getByTestId('compose-action-start'));
    await act(async () => {
      fireEvent.press(await screen.findByTestId('danger-confirm-confirm'));
    });

    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          operation: 'start',
          path: `${project.path},${overridePath}`,
        }),
      ),
    );
  });

  it('deletes without asking to discard unsaved YAML', async () => {
    await openYamlTab();
    fireEvent.changeText(screen.getByTestId('compose-yaml-editor'), YAML_EDITED);
    fireEvent.press(screen.getByText(t('containers.compose.tabs.services')));

    fireEvent.press(screen.getByTestId('compose-action-delete'));
    await act(async () => {
      fireEvent.press(await screen.findByTestId('danger-confirm-confirm'));
    });

    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ operation: 'delete' }),
      ),
    );
    expect(screen.queryByText(t('containers.compose.confirm.discardTitle'))).toBeNull();
    expect(mockBack).toHaveBeenCalled();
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
