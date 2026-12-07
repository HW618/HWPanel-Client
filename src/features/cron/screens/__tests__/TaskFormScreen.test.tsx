// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as cronApi from '../../api/cron';
import { TaskFormScreen } from '../TaskFormScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const params: { serverId: string; taskId?: string } = { serverId: 'srv-1' };
const mockBack = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => params,
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: mockReplace }),
}));

jest.mock('@/features/servers/api/serverRegistry', () => ({
  SERVERS_QUERY_KEY: ['servers', 'list'],
  getServer: jest.fn(),
  listServers: jest.fn(),
}));

jest.mock('@/features/servers/api/session', () => ({
  openServerSession: jest.fn(),
}));

jest.mock('@/features/websites/hooks/useWebsites', () => ({
  useWebsites: () => ({ list: [] }),
}));

jest.mock('../../api/cron', () => ({
  ...jest.requireActual('../../api/cron'),
  createCronTask: jest.fn(),
  fetchCronTaskDetail: jest.fn(),
  fetchCronTasks: jest.fn(),
  fetchNextRuns: jest.fn(),
  updateCronTask: jest.fn(),
}));

jest.mock('../../api/backups', () => ({
  ...jest.requireActual('../../api/backups'),
  fetchBackupTargets: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockListServers = registryApi.listServers as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockCreate = cronApi.createCronTask as jest.Mock;
const mockDetail = cronApi.fetchCronTaskDetail as jest.Mock;
const mockTasks = cronApi.fetchCronTasks as jest.Mock;
const mockUpdate = cronApi.updateCronTask as jest.Mock;
const mockNext = cronApi.fetchNextRuns as jest.Mock;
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
    dbName: '',
    dbType: '',
    downloadAccountID: 0,
    raw,
    script: '',
    sourceAccountIDs: '',
    sourceDir: '',
    urlItems: raw.urlItems,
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
  mockListServers.mockResolvedValue([server()]);
  delete params.taskId;
  mockGetServer.mockResolvedValue(server());
  mockOpenSession.mockResolvedValue({});
  mockNext.mockResolvedValue(['2099-12-02 03:00:00']);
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
        id: 9,
        name: 'health',
        retainCopies: 1,
        retryTimes: 0,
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

  it('does not submit an invalid URL', async () => {
    renderScreen();
    await screen.findByText('2099-12-02 03:00');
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

  it('includes the edited schedule in the content update instead of dropping it', async () => {
    params.taskId = '7';
    const base = urlDetail();
    let current: Record<string, unknown> & { spec: string } = {
      ...base,
      raw: { ...(base.raw as Record<string, unknown>), spec: '0 3 * * *' },
      spec: '0 3 * * *',
    };
    mockDetail.mockImplementation(async () => current);
    mockUpdate.mockImplementation(async (_session, body: Record<string, unknown>) => {
      current = { ...current, raw: body, spec: String(body.spec) };
    });

    renderScreen();
    await waitFor(() =>
      expect(screen.getByTestId('task-form-url-input')).toHaveDisplayValue(
        'http://127.0.0.1/health',
      ),
    );
    fireEvent.changeText(screen.getByTestId('task-form-schedule-editor-hour-input'), '4');
    fireEvent.press(screen.getByTestId('task-form-save'));

    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ spec: '0 4 * * *' }),
      ),
    );
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
  });
});
