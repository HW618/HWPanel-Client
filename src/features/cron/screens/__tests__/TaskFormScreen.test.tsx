// i18n-allow-cjk-file -- assertions exercise the zh-CN form copy.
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

const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ serverId: 'srv-1' }),
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/features/servers/api/serverRegistry', () => ({
  getServer: jest.fn(),
  listServers: jest.fn(),
}));

jest.mock('@/features/servers/api/session', () => ({
  openServerSession: jest.fn(),
}));

jest.mock('../../api/cron', () => ({
  ...jest.requireActual('../../api/cron'),
  createCronTask: jest.fn(),
  fetchCronAlertChannels: jest.fn(),
  fetchCronAppOptions: jest.fn(),
  fetchCronBackupOptions: jest.fn(),
  fetchCronContainerNames: jest.fn(),
  fetchCronDatabaseOptions: jest.fn(),
  fetchCronTaskDetail: jest.fn(),
  fetchCronUsers: jest.fn(),
  fetchCronWebsiteOptions: jest.fn(),
  fetchNextRuns: jest.fn(),
  updateCronTask: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockCreate = cronApi.createCronTask as jest.Mock;
const mockFetchAlerts = cronApi.fetchCronAlertChannels as jest.Mock;
const mockFetchApps = cronApi.fetchCronAppOptions as jest.Mock;
const mockFetchBackups = cronApi.fetchCronBackupOptions as jest.Mock;
const mockFetchDatabases = cronApi.fetchCronDatabaseOptions as jest.Mock;
const mockFetchUsers = cronApi.fetchCronUsers as jest.Mock;
const mockFetchWebsites = cronApi.fetchCronWebsiteOptions as jest.Mock;
const mockFetchNext = cronApi.fetchNextRuns as jest.Mock;
const t = i18n.t.bind(i18n);

function server(): ServerRecord {
  return {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-12-02T00:00:00.000Z',
    endpoint: 'https://panel.example.com',
    id: 'srv-1',
    isDefault: true,
    name: 'Test',
    panelVersion: 'v2.5.1',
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
          <TaskFormScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetServer.mockResolvedValue(server());
  mockOpenSession.mockResolvedValue({});
  mockCreate.mockResolvedValue(undefined);
  mockFetchAlerts.mockResolvedValue([
    { id: 2, name: 'Ops mail', type: 'email' },
    { id: 4, name: 'Deployment hook', type: 'custom' },
  ]);
  mockFetchApps.mockResolvedValue([{ id: '7', label: 'WordPress', meta: 'wordpress' }]);
  mockFetchBackups.mockResolvedValue([]);
  mockFetchDatabases.mockResolvedValue([]);
  mockFetchUsers.mockResolvedValue(['root', 'deploy']);
  mockFetchWebsites.mockResolvedValue([
    { id: '3', label: 'shop.example.com', meta: 'shop' },
    { id: '4', label: 'api.example.com', meta: 'api' },
  ]);
  mockFetchNext.mockResolvedValue(['2026-12-03 03:00:00']);
});

describe('TaskFormScreen', () => {
  it('creates a shell task with a selected user, retry count and alert settings', async () => {
    renderScreen();

    await screen.findByTestId('cron-task-user');
    fireEvent.changeText(screen.getByTestId('cron-task-name-input'), 'nightly-backup');
    expect(await screen.findByText('root')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('cron-task-script-input'), 'printf ok');
    fireEvent.changeText(screen.getByTestId('cron-task-retry-input'), '2');
    fireEvent(screen.getByTestId('cron-task-alert'), 'valueChange', true);

    await screen.findByTestId('cron-task-alert-channel-2');
    fireEvent.press(screen.getByTestId('cron-task-alert-channel-2'));
    fireEvent.changeText(screen.getByTestId('cron-task-alert-count-input'), '4');
    fireEvent.press(screen.getByTestId('cron-task-save'));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        alertCount: 4,
        alertMethods: ['2'],
        alertTriggerMode: 'failed',
        name: 'nightly-backup',
        retryTimes: 2,
        script: 'printf ok',
        type: 'shell',
        user: 'root',
      }),
    );
  });

  it('blocks invalid retry and alert limits before submitting', async () => {
    renderScreen();

    await screen.findByTestId('cron-task-user');
    fireEvent.changeText(screen.getByTestId('cron-task-name-input'), 'invalid controls');
    fireEvent.changeText(screen.getByTestId('cron-task-script-input'), 'printf ok');
    fireEvent.changeText(screen.getByTestId('cron-task-retry-input'), '-1');
    fireEvent(screen.getByTestId('cron-task-alert'), 'valueChange', true);
    await screen.findByTestId('cron-task-alert-channel-2');
    fireEvent.press(screen.getByTestId('cron-task-alert-channel-2'));
    fireEvent.changeText(screen.getByTestId('cron-task-alert-count-input'), '31');
    fireEvent.press(screen.getByTestId('cron-task-save'));

    expect(screen.getByText(t('cron.form.errors.retry'))).toBeOnTheScreen();
    expect(screen.getByText(t('cron.form.errors.alertCount'))).toBeOnTheScreen();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('submits selected website IDs returned by the panel', async () => {
    mockFetchBackups.mockResolvedValue([{ id: 1, name: 'Local', type: 'LOCAL' }]);
    renderScreen();

    await screen.findByTestId('cron-task-user');
    fireEvent.changeText(screen.getByTestId('cron-task-name-input'), 'website backup');
    fireEvent.press(screen.getByTestId('cron-task-type-website'));
    await screen.findByTestId('cron-task-website-3');
    fireEvent.press(screen.getByTestId('cron-task-website-3'));
    fireEvent.press(screen.getByTestId('cron-task-website-4'));
    await screen.findByTestId('cron-task-backup-1');
    fireEvent.press(screen.getByTestId('cron-task-backup-1'));
    fireEvent.press(screen.getByTestId('cron-task-save'));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        downloadAccountID: 1,
        sourceAccountIDs: '1',
        type: 'website',
        website: '3,4',
      }),
    );
  });
});
