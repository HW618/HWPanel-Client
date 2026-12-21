// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as cronApi from '../../api/cron';
import { TaskRecordScreen } from '../TaskRecordScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const params = { recordId: '4', serverId: 'srv-1', taskId: '6' };
const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => {},
  useLocalSearchParams: () => params,
  useRouter: () => ({ back: jest.fn(), push: mockPush, replace: mockReplace }),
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
  fetchCronRecordLog: jest.fn(),
  fetchCronRecords: jest.fn(),
  fetchCronTaskDetail: jest.fn(),
  runCronTask: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockRecords = cronApi.fetchCronRecords as jest.Mock;
const mockLog = cronApi.fetchCronRecordLog as jest.Mock;
const mockDetail = cronApi.fetchCronTaskDetail as jest.Mock;
const mockRun = cronApi.runCronTask as jest.Mock;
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

function failedRecord() {
  return {
    id: 4,
    intervalMs: 1236,
    message: 'stdout: boom, err: exit status 3',
    result: '',
    startTime: '2026-12-01 23:33:24',
    status: 'Failed',
    targetPath: '',
    taskId: 'task-6',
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
          <TaskRecordScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetServer.mockResolvedValue(server());
  mockOpenSession.mockResolvedValue({});
  mockRecords.mockResolvedValue([failedRecord()]);
  mockLog.mockResolvedValue('boom log');
  mockRun.mockResolvedValue(undefined);
  mockDetail.mockResolvedValue({
    command: '',
    containerName: '',
    dbName: '',
    dbType: '',
    downloadAccountID: 0,
    executor: 'bash',
    id: 6,
    name: 'nightly',
    raw: { id: 6, name: 'nightly', spec: '0 8 * * *', type: 'shell' },
    retainCopies: 1,
    retryTimes: 0,
    scopes: [],
    script: 'echo boom; exit 3',
    scriptMode: 'input',
    sourceAccountIDs: '',
    sourceDir: '',
    spec: '0 8 * * *',
    timeout: 60,
    type: 'shell',
    url: '',
    urlItems: [],
    user: '',
    website: '',
  });
});

describe('TaskRecordScreen', () => {
  it('reports that exact failed run with its summary and raw log', async () => {
    renderScreen();

    expect(await screen.findByTestId('task-record-status')).toHaveTextContent(
      t('status.cronRun.failed'),
    );
    expect(screen.getByText('stdout: boom, err: exit status 3')).toBeOnTheScreen();
    expect(screen.getByTestId('task-record-timeline')).toBeOnTheScreen();
    expect(screen.getByText('boom log')).toBeOnTheScreen();
    expect(screen.getByText('echo boom; exit 3')).toBeOnTheScreen();
  });

  it('opens the schedule editor for that task', async () => {
    renderScreen();
    await screen.findByTestId('task-record-status');

    fireEvent.press(screen.getByTestId('task-record-schedule'));

    expect(mockPush).toHaveBeenCalledWith({
      params: { serverId: 'srv-1', taskId: '6' },
      pathname: '/(tabs)/tasks/[taskId]/schedule',
    });
  });

  it('re-runs a failed task and returns to the task page', async () => {
    renderScreen();
    await screen.findByTestId('task-record-status');

    fireEvent.press(screen.getByTestId('task-record-rerun'));

    await waitFor(() => expect(mockRun).toHaveBeenCalledWith(expect.anything(), 6));
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        params: { serverId: 'srv-1', taskId: '6' },
        pathname: '/(tabs)/tasks/[taskId]',
      }),
    );
  });

  it('shows a not-found state instead of the latest run when the record is missing', async () => {
    mockRecords.mockResolvedValue([]);
    renderScreen();

    expect(await screen.findByTestId('task-record-not-found')).toBeOnTheScreen();
    expect(screen.queryByTestId('task-record-status')).toBeNull();
  });
});
