// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as cronApi from '../../api/cron';
import type { CronRecord, CronTask } from '../../api/types';
import { TasksScreen } from '../TasksScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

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

jest.mock('../../api/cron', () => ({
  ...jest.requireActual('../../api/cron'),
  deleteCronTask: jest.fn(),
  fetchCronRecords: jest.fn(),
  fetchCronTasks: jest.fn(),
  runCronTask: jest.fn(),
  setCronEnabled: jest.fn(),
  stopCronRecord: jest.fn(),
}));

const mockListServers = registryApi.listServers as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchTasks = cronApi.fetchCronTasks as jest.Mock;
const mockSetEnabled = cronApi.setCronEnabled as jest.Mock;
const mockRun = cronApi.runCronTask as jest.Mock;
const mockStop = cronApi.stopCronRecord as jest.Mock;
const mockFetchRecords = cronApi.fetchCronRecords as jest.Mock;
const mockDelete = cronApi.deleteCronTask as jest.Mock;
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

function task(overrides: Partial<CronTask> = {}): CronTask {
  return {
    enabled: true,
    id: 1,
    lastRecordStatus: 'Success',
    lastRecordTime: '2026-11-30 03:00:00',
    name: 'nightly',
    running: false,
    spec: '0 3 * * *',
    status: 'Enable',
    target: '',
    type: 'shell',
    ...overrides,
  };
}

function recordItem(overrides: Partial<CronRecord> = {}): CronRecord {
  return {
    id: 77,
    intervalMs: 5000,
    message: '',
    result: '',
    startTime: '2026-11-30 04:00:00',
    status: 'Waiting',
    targetPath: '',
    taskId: 'task-77',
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
            <TasksScreen />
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
  mockFetchTasks.mockResolvedValue([
    task(),
    task({
      enabled: false,
      id: 2,
      lastRecordStatus: '',
      lastRecordTime: '',
      name: 'sync',
      spec: '*/5 * * * *',
      status: 'Disable',
      type: 'curl',
    }),
    task({
      id: 3,
      lastRecordStatus: 'Waiting',
      lastRecordTime: '2026-11-30 04:00:00',
      name: 'busy',
      running: true,
      spec: '0 4 * * *',
    }),
  ]);
  mockSetEnabled.mockResolvedValue(undefined);
  mockRun.mockResolvedValue(undefined);
  mockStop.mockResolvedValue(undefined);
  mockDelete.mockResolvedValue(undefined);
  mockFetchRecords.mockResolvedValue([recordItem()]);
});

describe('TasksScreen', () => {
  it('renders tasks with human schedules and type labels', async () => {
    renderScreen();

    expect(await screen.findByText('nightly')).toBeOnTheScreen();
    expect(screen.getByText('Shell 脚本 · 每天 03:00')).toBeOnTheScreen();
    expect(screen.getByText('URL 访问 · 每 5 分钟')).toBeOnTheScreen();
    expect(
      screen.getByText(t('cron.list.lastRun', { time: '2026-11-30 03:00:00' })),
    ).toBeOnTheScreen();
  });

  it('filters by enabled, disabled and running', async () => {
    renderScreen();
    await screen.findByText('nightly');

    fireEvent.press(screen.getByTestId('tasks-filter-enabled'));
    expect(screen.getByText('nightly')).toBeOnTheScreen();
    expect(screen.queryByText('sync')).toBeNull();
    expect(screen.queryByText('busy')).toBeNull();

    fireEvent.press(screen.getByTestId('tasks-filter-disabled'));
    expect(screen.getByText('sync')).toBeOnTheScreen();
    expect(screen.queryByText('nightly')).toBeNull();

    fireEvent.press(screen.getByTestId('tasks-filter-running'));
    expect(screen.getByText('busy')).toBeOnTheScreen();
    expect(screen.queryByText('nightly')).toBeNull();
  });

  it('searches by name on submit', async () => {
    renderScreen();
    await screen.findByText('nightly');

    fireEvent.changeText(screen.getByTestId('tasks-search'), ' night ');
    fireEvent(screen.getByTestId('tasks-search'), 'submitEditing');

    await waitFor(() =>
      expect(mockFetchTasks).toHaveBeenLastCalledWith(expect.anything(), 'night'),
    );
  });

  it('optimistically toggles a task and reports success', async () => {
    renderScreen();
    await screen.findByText('sync');

    fireEvent(screen.getByTestId('cron-switch-2'), 'valueChange', true);

    await waitFor(() => expect(mockSetEnabled).toHaveBeenCalledWith(expect.anything(), 2, true));
    expect((await screen.findAllByText(t('cron.toast.enabled'))).length).toBeGreaterThan(0);
    expect(mockFetchTasks).toHaveBeenCalledTimes(2);
  });

  it('rolls back and reports failure when toggling fails', async () => {
    mockSetEnabled.mockRejectedValue(new Error('nope'));
    renderScreen();
    await screen.findByText('sync');

    fireEvent(screen.getByTestId('cron-switch-2'), 'valueChange', true);

    expect(await screen.findByText(t('cron.toast.failed'))).toBeOnTheScreen();
    await waitFor(() => expect(mockFetchTasks).toHaveBeenCalledTimes(2));
  });

  it('runs a task and opens its history', async () => {
    renderScreen();
    await screen.findByText('nightly');

    fireEvent.press(screen.getByTestId('cron-run-1'));

    await waitFor(() => expect(mockRun).toHaveBeenCalledWith(expect.anything(), 1));
    expect(await screen.findByText(t('cron.toast.runStarted'))).toBeOnTheScreen();
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/tasks/[taskId]',
      params: { serverId: 'srv-1', taskId: '1' },
    });
  });

  it('stops the running record', async () => {
    renderScreen();
    await screen.findByText('busy');

    fireEvent.press(screen.getByTestId('cron-stop-3'));

    await waitFor(() => expect(mockFetchRecords).toHaveBeenCalled());
    expect(mockStop).toHaveBeenCalledWith(expect.anything(), 77);
    expect(await screen.findByText(t('cron.toast.stopped'))).toBeOnTheScreen();
  });

  it('deletes only after the danger confirmation', async () => {
    renderScreen();
    await screen.findByText('nightly');

    fireEvent.press(screen.getByTestId('cron-delete-1'));
    expect(await screen.findByText(t('cron.confirm.deleteTitle'))).toBeOnTheScreen();
    expect(mockDelete).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('danger-confirm-confirm'));

    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(expect.anything(), 1));
    expect(await screen.findByText(t('cron.toast.deleted'))).toBeOnTheScreen();
  });

  it('surfaces a failed delete and keeps the dialog open', async () => {
    mockDelete.mockRejectedValue(new Error('boom'));
    renderScreen();
    await screen.findByText('nightly');

    fireEvent.press(screen.getByTestId('cron-delete-1'));
    expect(await screen.findByText(t('cron.confirm.deleteTitle'))).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('danger-confirm-confirm'));

    expect(await screen.findByText(t('cron.toast.failed'))).toBeOnTheScreen();
    expect(screen.getByText(t('cron.confirm.deleteTitle'))).toBeOnTheScreen();
  });

  it('opens a task from its card', async () => {
    renderScreen();
    await screen.findByText('nightly');

    fireEvent.press(within(screen.getByTestId('cron-card-1')).getByText('nightly'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(tabs)/tasks/[taskId]',
      params: { serverId: 'srv-1', taskId: '1' },
    });
  });

  it('opens the schedule and the gated content editor from a card', async () => {
    mockFetchTasks.mockResolvedValue([
      task({ id: 3, name: 'nightly', type: 'curl' }),
      task({ id: 4, name: 'backup', type: 'directory' }),
    ]);
    renderScreen();
    await screen.findByText('nightly');

    fireEvent.press(screen.getByTestId('cron-schedule-3'));
    expect(mockPush).toHaveBeenCalledWith({
      params: { serverId: 'srv-1', taskId: '3' },
      pathname: '/(tabs)/tasks/[taskId]/schedule',
    });

    fireEvent.press(screen.getByTestId('cron-edit-3'));
    expect(mockPush).toHaveBeenCalledWith({
      params: { serverId: 'srv-1', taskId: '3' },
      pathname: '/(tabs)/tasks/[taskId]/edit',
    });

    expect(screen.queryByTestId('cron-edit-4')).toBeNull();
    expect(screen.getAllByText(t('cron.schedule.readonly')).length).toBeGreaterThan(0);
  });

  it('links the latest failure banner to that exact record', async () => {
    mockFetchTasks.mockResolvedValue([
      task({
        id: 5,
        lastRecordStatus: 'Failed',
        lastRecordTime: '2026-12-01 23:33:24',
        name: 'failing',
      }),
    ]);
    mockFetchRecords.mockResolvedValue([
      recordItem({
        id: 4,
        message: 'stdout: boom',
        startTime: '2026-12-01 23:33:24',
        status: 'Failed',
      }),
    ]);
    renderScreen();

    expect(await screen.findByTestId('tasks-failure-banner')).toBeOnTheScreen();
    expect(screen.getByText(/failing · 2026-12-01 23:33:24/)).toBeOnTheScreen();
    // The banner renders as soon as the task list lands; its message comes from
    // a second query that can resolve a tick later.
    expect(await screen.findByText(/stdout: boom/)).toBeOnTheScreen();

    fireEvent.press(screen.getByText(t('cron.failure.action')));

    expect(mockPush).toHaveBeenCalledWith({
      params: { recordId: '4', serverId: 'srv-1', taskId: '5' },
      pathname: '/(tabs)/tasks/[taskId]/records/[recordId]',
    });
  });

  it('opens the creation form from the plus button', async () => {
    renderScreen();
    await screen.findByText('nightly');

    fireEvent.press(screen.getByTestId('tasks-create'));

    expect(mockPush).toHaveBeenCalledWith({
      params: { serverId: 'srv-1' },
      pathname: '/(tabs)/tasks/new',
    });
  });
});
