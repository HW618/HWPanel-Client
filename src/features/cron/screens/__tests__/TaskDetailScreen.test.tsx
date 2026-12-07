// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as cronApi from '../../api/cron';
import type { CronRecord, CronTask } from '../../api/types';
import { TaskDetailScreen } from '../TaskDetailScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockBack = jest.fn();

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
}));

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ serverId: 'srv-1', taskId: '1' }),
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

jest.mock('../../api/cron', () => ({
  ...jest.requireActual('../../api/cron'),
  deleteCronTask: jest.fn(),
  fetchCronRecordLog: jest.fn(),
  fetchCronRecords: jest.fn(),
  fetchCronTasks: jest.fn(),
  fetchNextRuns: jest.fn(),
  runCronTask: jest.fn(),
  setCronEnabled: jest.fn(),
  stopCronRecord: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockListServers = registryApi.listServers as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockFetchTasks = cronApi.fetchCronTasks as jest.Mock;
const mockFetchRecords = cronApi.fetchCronRecords as jest.Mock;
const mockFetchLog = cronApi.fetchCronRecordLog as jest.Mock;
const mockFetchNext = cronApi.fetchNextRuns as jest.Mock;
const mockRun = cronApi.runCronTask as jest.Mock;
const mockStop = cronApi.stopCronRecord as jest.Mock;
const mockDelete = cronApi.deleteCronTask as jest.Mock;
const t = i18n.t.bind(i18n);

function server(): ServerRecord {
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
    lastRecordStatus: 'Waiting',
    lastRecordTime: '2026-11-30 03:00:00',
    name: 'nightly',
    running: true,
    spec: '0 3 * * *',
    status: 'Enable',
    target: '',
    type: 'shell',
    ...overrides,
  };
}

function record(overrides: Partial<CronRecord> = {}): CronRecord {
  return {
    id: 9,
    intervalMs: 2500,
    message: '',
    result: '',
    startTime: '2026-11-30 03:00:00',
    status: 'Waiting',
    targetPath: '',
    taskId: 'task-9',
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
            <TaskDetailScreen />
          </DangerConfirmProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockListServers.mockResolvedValue([server()]);
  mockGetServer.mockResolvedValue(server());
  mockOpenSession.mockResolvedValue({});
  mockFetchTasks.mockResolvedValue([task()]);
  mockFetchRecords.mockResolvedValue([
    record(),
    record({ id: 8, intervalMs: 8000, startTime: '2026-11-30 02:00:00', status: 'Success' }),
  ]);
  mockFetchLog.mockImplementation(async (_session, id: number) =>
    id === 9 ? 'running log' : 'done log',
  );
  mockFetchNext.mockResolvedValue(['2026-11-30 09:00:00']);
  mockRun.mockResolvedValue(undefined);
  mockStop.mockResolvedValue(undefined);
  mockDelete.mockResolvedValue(undefined);
});

describe('TaskDetailScreen', () => {
  it('renders the header, next run and execution history', async () => {
    renderScreen();

    expect(await screen.findByTestId('task-detail-header')).toBeOnTheScreen();
    expect(screen.getByText('nightly')).toBeOnTheScreen();
    expect(screen.getByText('Shell 脚本 · 每天 03:00')).toBeOnTheScreen();
    expect(await screen.findByTestId('task-next-run')).toHaveTextContent(
      t('cron.detail.next', { time: '2026-11-30 09:00:00' }),
    );
    expect(screen.getByTestId('cron-record-9')).toBeOnTheScreen();
    expect(screen.getByTestId('cron-record-8')).toBeOnTheScreen();
    expect(await screen.findByText('running log')).toBeOnTheScreen();
  });

  it('switches the inspected record log', async () => {
    renderScreen();
    await screen.findByText('running log');

    fireEvent.press(screen.getByTestId('cron-record-8'));

    expect(await screen.findByText('done log')).toBeOnTheScreen();
    expect(mockFetchLog).toHaveBeenLastCalledWith(expect.anything(), 8);
  });

  it('copies the selected log', async () => {
    renderScreen();
    await screen.findByText('running log');

    fireEvent.press(screen.getByText(t('cron.detail.copy')));

    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('running log');
  });

  it('stops the running record', async () => {
    renderScreen();
    await screen.findByTestId('task-detail-stop');

    fireEvent.press(screen.getByTestId('task-detail-stop'));

    await waitFor(() => expect(mockStop).toHaveBeenCalledWith(expect.anything(), 9));
    expect((await screen.findAllByText(t('cron.toast.stopped'))).length).toBeGreaterThan(0);
  });

  it('runs the task on demand', async () => {
    mockFetchTasks.mockResolvedValue([
      task({ lastRecordStatus: 'Success', lastRecordTime: '2026-11-30 03:00:00', running: false }),
    ]);
    renderScreen();
    await screen.findByTestId('task-detail-run');

    fireEvent.press(screen.getByTestId('task-detail-run'));

    await waitFor(() => expect(mockRun).toHaveBeenCalledWith(expect.anything(), 1));
  });

  it('deletes after confirmation and leaves the page', async () => {
    mockFetchTasks.mockResolvedValue([task({ lastRecordStatus: 'Success', running: false })]);
    renderScreen();
    await screen.findByText('nightly');

    fireEvent.press(screen.getByTestId('task-detail-delete'));
    expect(await screen.findByText(t('cron.confirm.deleteTitle'))).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('danger-confirm-confirm'));

    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(expect.anything(), 1));
    expect(mockBack).toHaveBeenCalled();
  });

  it('shows the gone state when the task disappears', async () => {
    mockFetchTasks.mockResolvedValue([]);
    renderScreen();

    expect(await screen.findByTestId('task-detail-gone')).toBeOnTheScreen();
  });

  it('generates a fresh 7-day window on every history refresh', async () => {
    jest.useFakeTimers({
      doNotFake: [
        'clearImmediate',
        'clearInterval',
        'clearTimeout',
        'nextTick',
        'queueMicrotask',
        'setImmediate',
        'setInterval',
        'setTimeout',
      ],
    });

    try {
      jest.setSystemTime(new Date('2026-11-30T10:00:00.000Z'));
      mockFetchTasks.mockResolvedValue([
        task({
          lastRecordStatus: 'Success',
          lastRecordTime: '2026-11-30 03:00:00',
          running: false,
        }),
      ]);
      mockFetchRecords.mockResolvedValue([
        record({ id: 8, intervalMs: 8000, startTime: '2026-11-30 02:00:00', status: 'Success' }),
      ]);

      renderScreen();
      await screen.findByTestId('cron-record-8');
      expect(mockFetchRecords).toHaveBeenCalledTimes(1);
      expect(mockFetchRecords).toHaveBeenLastCalledWith(expect.anything(), 1, {
        endTime: '2026-11-30T10:00:00.000Z',
        startTime: '2026-11-23T10:00:00.000Z',
      });

      jest.setSystemTime(new Date('2026-11-30T10:15:00.000Z'));
      fireEvent.press(screen.getByTestId('task-detail-refresh'));

      await waitFor(() => expect(mockFetchRecords).toHaveBeenCalledTimes(2));
      expect(mockFetchRecords).toHaveBeenLastCalledWith(expect.anything(), 1, {
        endTime: '2026-11-30T10:15:00.000Z',
        startTime: '2026-11-23T10:15:00.000Z',
      });
    } finally {
      jest.useRealTimers();
    }
  });
});
