// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as backupsApi from '../../api/backups';
import * as alertsApi from '../../api/alerts';
import * as cronApi from '../../api/cron';
import { TaskFormScreen } from '../TaskFormScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const params: { serverId: string; taskId?: string } = { serverId: 'srv-1' };
const mockBack = jest.fn();
const mockNavigate = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => params,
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

jest.mock('@/features/websites/hooks/useWebsites', () => ({
  useWebsites: () => ({ list: [] }),
}));

jest.mock('../../api/cron', () => ({
  ...jest.requireActual('../../api/cron'),
  createCronTask: jest.fn(),
  fetchContainerUsers: jest.fn(),
  fetchCronContainers: jest.fn(),
  fetchCronTaskDetail: jest.fn(),
  fetchCronTasks: jest.fn(),
  fetchDeviceUsers: jest.fn(),
  fetchNextRuns: jest.fn(),
  updateCronTask: jest.fn(),
}));

jest.mock('../../api/backups', () => ({
  ...jest.requireActual('../../api/backups'),
  fetchBackupTargets: jest.fn(),
}));

jest.mock('../../api/alerts', () => ({
  fetchCronAlertChannels: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockCreate = cronApi.createCronTask as jest.Mock;
const mockDetail = cronApi.fetchCronTaskDetail as jest.Mock;
const mockTasks = cronApi.fetchCronTasks as jest.Mock;
const mockUpdate = cronApi.updateCronTask as jest.Mock;
const mockNext = cronApi.fetchNextRuns as jest.Mock;
const mockTargets = backupsApi.fetchBackupTargets as jest.Mock;
const mockDeviceUsers = cronApi.fetchDeviceUsers as jest.Mock;
const mockContainers = cronApi.fetchCronContainers as jest.Mock;
const mockContainerUsers = cronApi.fetchContainerUsers as jest.Mock;
const mockAlertChannels = alertsApi.fetchCronAlertChannels as jest.Mock;
const t = i18n.t.bind(i18n);

function server(): ServerRecord {
  return {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: 'https://panel.example.com',
    id: 'srv-1',
    isDefault: true,
    name: 'Test panel',
  };
}

function urlDetail(): Record<string, unknown> {
  const raw = {
    alertCount: 0,
    alertMethod: '',
    alertTitle: '',
    alertTriggerMode: 'failed',
    executor: 'local',
    id: 7,
    name: 'health',
    retainCopies: 1,
    retryTimes: 0,
    spec: '*/15 * * * *',
    timeout: 30,
    type: 'curl',
    unknownField: 'keep',
    url: 'http://127.0.0.1/health',
    urlItems: [{ header: 'probe', url: 'http://127.0.0.1/health' }],
  };
  return {
    ...raw,
    alertCount: 0,
    alertMethod: '',
    alertTitle: '',
    alertTriggerMode: 'failed',
    command: '',
    containerName: '',
    dbName: '',
    dbType: '',
    downloadAccountID: 0,
    executor: 'local',
    raw,
    scopes: [],
    script: '',
    scriptMode: '',
    sourceAccountIDs: '',
    sourceDir: '',
    urlItems: raw.urlItems,
    user: '',
    website: '',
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
          <TaskFormScreen mode={params.taskId == null ? 'create' : 'edit'} />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  delete params.taskId;
  mockGetServer.mockResolvedValue(server());
  mockOpenSession.mockResolvedValue({});
  mockNext.mockResolvedValue(['2099-12-02 03:00:00']);
  mockTargets.mockResolvedValue([]);
  mockDeviceUsers.mockResolvedValue(['root']);
  mockContainers.mockResolvedValue([]);
  mockContainerUsers.mockResolvedValue([]);
  mockAlertChannels.mockResolvedValue([]);
  mockTasks.mockResolvedValue([]);
  mockCreate.mockResolvedValue(undefined);
  mockUpdate.mockResolvedValue(undefined);
});

describe('TaskFormScreen', () => {
  it('creates a URL task, re-reads it and opens the detail', async () => {
    mockTasks.mockResolvedValue([
      {
        enabled: true,
        id: 9,
        lastRecordStatus: '',
        lastRecordTime: '',
        name: 'health',
        running: false,
        spec: '0 3 * * *',
        status: 'Enable',
        type: 'curl',
      },
    ]);
    mockDetail.mockResolvedValue({
      ...urlDetail(),
      id: 9,
      name: 'health',
      spec: '0 3 * * *',
      raw: {
        alertCount: 0,
        alertMethod: '',
        alertTitle: '',
        alertTriggerMode: 'failed',
        id: 9,
        name: 'health',
        retainCopies: 1,
        retryTimes: 3,
        spec: '0 3 * * *',
        timeout: 30,
        type: 'curl',
        url: 'http://127.0.0.1/health',
        urlItems: [{ header: '', url: 'http://127.0.0.1/health' }],
      },
      timeout: 30,
      type: 'curl',
      url: 'http://127.0.0.1/health',
      urlItems: [{ header: '', url: 'http://127.0.0.1/health' }],
    });

    renderScreen();
    await screen.findByText('2099-12-02 03:00');
    fireEvent.press(screen.getByTestId('task-form-type-curl'));
    fireEvent.changeText(screen.getByTestId('task-form-name-input'), 'health');
    fireEvent.changeText(screen.getByTestId('task-form-url-input'), 'http://127.0.0.1/health');
    fireEvent.press(screen.getByTestId('task-form-save'));

    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          name: 'health',
          spec: '0 3 * * *',
          type: 'curl',
          url: 'http://127.0.0.1/health',
          urlItems: [{ header: '', url: 'http://127.0.0.1/health' }],
        }),
      ),
    );
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        params: { serverId: 'srv-1', taskId: '9' },
        pathname: '/(tabs)/tasks/[taskId]',
      }),
    );
  });

  it('treats a successful create with a failed read-back as created, not failed', async () => {
    mockTasks.mockRejectedValue(new Error('read-back down'));

    renderScreen();
    await screen.findByText('2099-12-02 03:00');
    fireEvent.press(screen.getByTestId('task-form-type-curl'));
    fireEvent.changeText(screen.getByTestId('task-form-name-input'), 'health');
    fireEvent.changeText(screen.getByTestId('task-form-url-input'), 'http://127.0.0.1/health');
    fireEvent.press(screen.getByTestId('task-form-save'));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(t('cron.form.createdUnlocated'))).toBeOnTheScreen();
    expect(mockNavigate).toHaveBeenCalledWith({
      params: { serverId: 'srv-1' },
      pathname: '/(tabs)/tasks',
    });
    expect(screen.queryByText(t('cron.toast.failed'))).toBeNull();
  });

  it('does not submit an invalid URL', async () => {
    renderScreen();
    await screen.findByText('2099-12-02 03:00');
    fireEvent.press(screen.getByTestId('task-form-type-curl'));
    fireEvent.changeText(screen.getByTestId('task-form-name-input'), 'health');
    fireEvent.changeText(screen.getByTestId('task-form-url-input'), 'not-a-url');
    fireEvent.press(screen.getByTestId('task-form-save'));

    expect(await screen.findByTestId('task-form-problem')).toBeOnTheScreen();
    expect(screen.getAllByText(t('cron.schedule.errors.invalidUrl')).length).toBeGreaterThan(0);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('edits URL content while preserving headers and other fields', async () => {
    params.taskId = '7';
    let current = urlDetail();
    mockDetail.mockImplementation(async () => current);
    mockUpdate.mockImplementation(async (_session, body: Record<string, unknown>) => {
      current = { ...current, raw: body, retryTimes: body.retryTimes };
    });

    renderScreen();
    await waitFor(() =>
      expect(screen.getByTestId('task-form-url-input')).toHaveDisplayValue(
        'http://127.0.0.1/health',
      ),
    );
    fireEvent.changeText(screen.getByTestId('task-form-retry-input'), '3');
    fireEvent.press(screen.getByTestId('task-form-save'));

    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          retryTimes: 3,
          unknownField: 'keep',
          urlItems: [{ header: 'probe', url: 'http://127.0.0.1/health' }],
        }),
      ),
    );
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
  });

  it('creates a host shell task with executor, script and optional user', async () => {
    renderScreen();
    await screen.findByText('2099-12-02 03:00');

    fireEvent.press(screen.getByTestId('task-form-type-shell'));
    fireEvent.changeText(screen.getByTestId('task-form-name-input'), 'nightly shell');
    fireEvent.changeText(screen.getByTestId('task-form-script'), 'echo hello\nls -la');
    fireEvent.press(screen.getByTestId('task-form-save'));

    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          command: '',
          containerName: '',
          executor: 'bash',
          name: 'nightly shell',
          script: 'echo hello\nls -la',
          scriptMode: 'input',
          spec: '0 3 * * *',
          type: 'shell',
          user: '',
        }),
      ),
    );
    await waitFor(() => expect(mockDeviceUsers).toHaveBeenCalled());
  });

  it('creates a shell task with alert settings from /alert/config/info', async () => {
    mockAlertChannels.mockResolvedValue([{ id: 11, title: '邮件通知', type: 'email' }]);
    renderScreen();
    await screen.findByText('2099-12-02 03:00');

    fireEvent.changeText(screen.getByTestId('task-form-name-input'), 'alerted shell');
    fireEvent.changeText(screen.getByTestId('task-form-script'), 'echo alert');
    await waitFor(() => expect(screen.getByTestId('task-form-alert-toggle')).toBeEnabled());
    fireEvent(screen.getByTestId('task-form-alert-toggle'), 'valueChange', true);
    fireEvent.press(screen.getByTestId('task-form-alert-channel-11'));
    fireEvent.changeText(screen.getByTestId('task-form-alert-count-input'), '5');
    fireEvent.press(screen.getByTestId('task-form-save'));

    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          alertCount: 5,
          alertMethod: '11',
          alertTitle: t('cron.form.alert.titleTemplate', {
            name: 'alerted shell',
            type: t('cron.form.types.shell'),
          }),
          alertTriggerMode: 'failed',
          type: 'shell',
        }),
      ),
    );
  });

  it('creates a log cleanup task with the website scope and a default name', async () => {
    renderScreen();
    await screen.findByText('2099-12-02 03:00');

    fireEvent.press(screen.getByTestId('task-form-type-cleanLog'));
    expect(screen.getByTestId('task-form-name-input')).toHaveDisplayValue(
      t('cron.form.cleanLogName'),
    );
    expect(screen.getByTestId('task-form-scope-website')).toHaveTextContent(
      t('cron.form.cleanLogWebsite'),
    );
    fireEvent.press(screen.getByTestId('task-form-save'));

    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          name: t('cron.form.cleanLogName'),
          scopes: ['website'],
          type: 'cleanLog',
        }),
      ),
    );
  });
});
