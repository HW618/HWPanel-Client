// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as cronApi from '../../api/cron';
import type { CronTaskDetail } from '../../api/types';
import { TaskScheduleScreen } from '../TaskScheduleScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const params = { serverId: 'srv-1', taskId: '8' };
const mockBack = jest.fn();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => params,
  useRouter: () => ({ back: mockBack, push: mockPush, replace: jest.fn() }),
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
  fetchCronTaskDetail: jest.fn(),
  fetchNextRuns: jest.fn(),
  updateCronTask: jest.fn(),
}));

jest.mock('../../api/backups', () => ({
  ...jest.requireActual('../../api/backups'),
  fetchBackupTargets: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockDetail = cronApi.fetchCronTaskDetail as jest.Mock;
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

function detail(overrides: Record<string, unknown> = {}): CronTaskDetail {
  const raw: Record<string, unknown> = {
    downloadAccountID: 1,
    executor: 'local',
    id: 8,
    name: 'web backup',
    retainCopies: 2,
    sourceAccountIDs: '1',
    spec: '0 2 * * *',
    timeout: 3600,
    type: 'website',
    website: 'demo.local',
    ...overrides,
  };
  return {
    alertCount: 0,
    alertMethod: '',
    alertTitle: '',
    alertTriggerMode: 'failed',
    command: '',
    containerName: '',
    dbName: '',
    dbType: '',
    downloadAccountID: Number(raw.downloadAccountID),
    executor: String(raw.executor ?? ''),
    id: Number(raw.id),
    name: String(raw.name),
    raw,
    retainCopies: Number(raw.retainCopies),
    retryTimes: 0,
    scopes: [],
    script: '',
    scriptMode: '',
    sourceAccountIDs: String(raw.sourceAccountIDs),
    sourceDir: '',
    spec: String(raw.spec),
    timeout: Number(raw.timeout),
    type: String(raw.type),
    url: '',
    urlItems: [],
    user: '',
    website: String(raw.website),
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
          <TaskScheduleScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetServer.mockResolvedValue(server());
  mockOpenSession.mockResolvedValue({});
  mockNext.mockResolvedValue(['2026-12-02 04:00:00', '2026-12-03 04:00:00']);
});

describe('TaskScheduleScreen', () => {
  it('shows the read-only content and saves only the schedule after a full-object update', async () => {
    let current = detail();
    mockDetail.mockImplementation(async () => current);
    mockUpdate.mockImplementation(async (_session, body: Record<string, unknown>) => {
      current = { ...current, raw: body, spec: String(body.spec) };
    });

    renderScreen();
    expect((await screen.findAllByText(/每天 02:00/)).length).toBeGreaterThan(0);
    expect(screen.getByText('demo.local')).toBeOnTheScreen();
    expect(screen.getByTestId('schedule-content')).toBeOnTheScreen();

    fireEvent.changeText(screen.getByTestId('schedule-editor-hour-input'), '4');
    await waitFor(() => expect(screen.getByTestId('schedule-save')).not.toBeDisabled());
    fireEvent.press(screen.getByTestId('schedule-save'));

    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          name: 'web backup',
          spec: '0 4 * * *',
          website: 'demo.local',
        }),
      ),
    );
    expect(await screen.findByTestId('schedule-saved')).toBeOnTheScreen();
    expect(screen.getByText(t('cron.schedule.saved'))).toBeOnTheScreen();
  });

  it('blocks submit when the task changed on the panel', async () => {
    let current = detail();
    mockDetail.mockImplementation(async () => current);

    renderScreen();
    await screen.findByTestId('schedule-content');
    fireEvent.changeText(screen.getByTestId('schedule-editor-hour-input'), '4');

    current = detail({ website: 'other.local' });
    fireEvent.press(screen.getByTestId('schedule-save'));

    expect(await screen.findByTestId('schedule-conflict')).toBeOnTheScreen();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('refuses to submit when a required content field is missing', async () => {
    mockDetail.mockResolvedValue(
      detail({
        downloadAccountID: 0,
        sourceAccountIDs: '',
      }),
    );

    renderScreen();
    await screen.findByTestId('schedule-content');
    fireEvent.changeText(screen.getByTestId('schedule-editor-hour-input'), '4');
    fireEvent.press(screen.getByTestId('schedule-save'));

    expect(await screen.findByTestId('schedule-problem')).toBeOnTheScreen();
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
