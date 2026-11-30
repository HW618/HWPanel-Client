// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import { TaskProgressScreen } from '../TaskProgressScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockReplace = jest.fn();
const mockRequest = jest.fn();

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
}));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({
    appName: 'openresty-demo',
    serverId: 'srv-1',
    taskId: 'task-1',
  }),
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: mockReplace }),
}));

jest.mock('@/features/servers/api/serverRegistry', () => ({
  SERVERS_QUERY_KEY: ['servers', 'list'],
  getServer: jest.fn(),
  listServers: jest.fn(),
}));

jest.mock('@/features/servers/api/session', () => ({
  openServerSession: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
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

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  });

  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <TaskProgressScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({ request: mockRequest });
  mockRequest.mockResolvedValue({
    data: { lines: ['Pulling image...'], taskStatus: 'Executing', totalLines: 1 },
    ok: true,
  });
});

afterEach(() => {
  jest.useRealTimers();
});

async function flush(ms = 0) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

describe('TaskProgressScreen', () => {
  it('streams logs and stops polling when the task succeeds', async () => {
    renderScreen();
    await flush();
    await flush();

    expect(await screen.findByText('Pulling image...')).toBeOnTheScreen();
    expect(screen.getByText(t('apps.task.status.running'))).toBeOnTheScreen();

    mockRequest.mockResolvedValue({
      data: { lines: ['Pulling image...', 'Done'], taskStatus: 'Success', totalLines: 2 },
      ok: true,
    });
    await flush(3000);
    await flush();

    expect(screen.getByText('Done')).toBeOnTheScreen();
    expect(screen.getByText(t('apps.task.status.success'))).toBeOnTheScreen();
    expect(screen.getByTestId('task-success-hint')).toBeOnTheScreen();

    const calls = mockRequest.mock.calls.length;
    await flush(9000);
    expect(mockRequest).toHaveBeenCalledTimes(calls);
  });

  it('shows the failure hint and keeps the log', async () => {
    mockRequest.mockResolvedValue({
      data: { lines: ['boom'], taskStatus: 'Failed', totalLines: 1 },
      ok: true,
    });
    renderScreen();
    await flush();
    await flush();

    expect(await screen.findByText('boom')).toBeOnTheScreen();
    expect(screen.getByText(t('apps.task.status.failed'))).toBeOnTheScreen();
    expect(screen.getByTestId('task-failed-hint')).toBeOnTheScreen();
  });

  it('stops polling after unmount', async () => {
    const view = renderScreen();
    await flush();
    await flush();
    await screen.findByText('Pulling image...');
    const calls = mockRequest.mock.calls.length;
    expect(calls).toBeGreaterThan(0);

    view.unmount();
    await flush(12000);

    expect(mockRequest).toHaveBeenCalledTimes(calls);
  });

  it('copies the collected log', async () => {
    renderScreen();
    await flush();
    await flush();
    await screen.findByText('Pulling image...');

    fireEvent.press(screen.getByText(t('apps.task.copy')));

    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('Pulling image...');
  });

  it('returns to the installed list once the install is done', async () => {
    mockRequest.mockResolvedValue({
      data: { lines: [], taskStatus: 'Success', totalLines: 0 },
      ok: true,
    });
    renderScreen();
    await flush();
    await flush();
    await screen.findByText(t('apps.task.status.success'));

    fireEvent.press(screen.getByTestId('task-action'));

    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/(tabs)/apps',
      params: { mode: 'installed', serverId: 'srv-1' },
    });
  });
});
