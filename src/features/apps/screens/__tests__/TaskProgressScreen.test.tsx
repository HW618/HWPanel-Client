// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createPanelError } from '@/core/errors/catalogue';
import { i18n } from '@/core/i18n';
import { MAX_LOG_LINES } from '@/core/logging/logBuffer';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import { TaskProgressScreen } from '../TaskProgressScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockNavigate = jest.fn();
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
  useRouter: () => ({
    back: jest.fn(),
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

    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: '/(tabs)/apps',
      params: { mode: 'installed', serverId: 'srv-1' },
    });
  });

  it('keeps running status on transient network read errors and recovers on retry', async () => {
    const networkError = createPanelError({ kind: 'network' });
    mockRequest
      .mockResolvedValueOnce({
        data: { lines: ['Step 1'], taskStatus: 'Executing', totalLines: 1 },
        ok: true,
      })
      .mockResolvedValueOnce({ error: networkError, ok: false })
      .mockResolvedValueOnce({
        data: { lines: ['Step 1', 'Step 2'], taskStatus: 'Success', totalLines: 2 },
        ok: true,
      });

    renderScreen();
    await flush();
    await flush();
    expect(await screen.findByText('Step 1')).toBeOnTheScreen();

    await flush(3000);
    expect(screen.getByText(t('apps.task.status.running'))).toBeOnTheScreen();
    expect(screen.queryByTestId('task-failed-hint')).toBeNull();
    expect(screen.getByTestId('task-read-error')).toHaveTextContent(networkError.message);
    expect(screen.queryByTestId('task-retry')).toBeNull();
    expect(screen.getByText('Step 1')).toBeOnTheScreen();

    await flush(3000);
    expect(screen.queryByTestId('task-read-error')).toBeNull();
    expect(screen.getByText('Step 2')).toBeOnTheScreen();
    expect(screen.getByText(t('apps.task.status.success'))).toBeOnTheScreen();
  });

  it('offers manual retry after auto-retries are exhausted without duplicating logs', async () => {
    const networkError = createPanelError({ kind: 'network' });
    mockRequest
      .mockResolvedValueOnce({
        data: { lines: ['Line 1'], taskStatus: 'Executing', totalLines: 1 },
        ok: true,
      })
      .mockResolvedValueOnce({ error: networkError, ok: false })
      .mockResolvedValueOnce({ error: networkError, ok: false })
      .mockResolvedValueOnce({ error: networkError, ok: false })
      .mockResolvedValueOnce({ error: networkError, ok: false })
      .mockResolvedValueOnce({
        data: { lines: ['Line 1', 'Line 2'], taskStatus: 'Success', totalLines: 2 },
        ok: true,
      });

    renderScreen();
    await flush();
    await flush();
    expect(await screen.findByText('Line 1')).toBeOnTheScreen();

    // 1 initial failure + 3 automatic retries => pauses with manual retry button
    await flush(3000);
    await flush(3000);
    await flush(3000);
    await flush(3000);

    expect(screen.getByText(t('apps.task.status.running'))).toBeOnTheScreen();
    expect(screen.queryByTestId('task-failed-hint')).toBeNull();
    expect(screen.getByTestId('task-retry')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('task-retry'));
    await flush();

    expect(screen.queryByTestId('task-read-error')).toBeNull();
    expect(screen.getByText(t('apps.task.status.success'))).toBeOnTheScreen();

    fireEvent.press(screen.getByText(t('apps.task.copy')));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('Line 1\nLine 2');
  });

  it('caps buffered task logs at MAX_LOG_LINES while preserving absolute read offset', async () => {
    const makeLines = (start: number, count: number) =>
      Array.from({ length: count }, (_, index) => `line-${start + index}`);

    mockRequest
      .mockResolvedValueOnce({
        data: { lines: makeLines(1, 500), taskStatus: 'Executing', totalLines: 500 },
        ok: true,
      })
      .mockResolvedValueOnce({
        data: { lines: makeLines(501, 500), taskStatus: 'Executing', totalLines: 1000 },
        ok: true,
      })
      .mockResolvedValueOnce({
        data: { lines: makeLines(701, 500), taskStatus: 'Executing', totalLines: 1200 },
        ok: true,
      })
      .mockResolvedValueOnce({
        data: { lines: makeLines(706, 500), taskStatus: 'Success', totalLines: 1205 },
        ok: true,
      });

    renderScreen();
    await flush();
    await flush();
    expect(await screen.findByText('line-1')).toBeOnTheScreen();

    await flush(3000);
    await flush(3000);
    await flush(3000);
    await flush();

    expect(screen.getByText(t('apps.task.status.success'))).toBeOnTheScreen();
    fireEvent.press(screen.getByText(t('apps.task.copy')));

    const copied = (Clipboard.setStringAsync as jest.Mock).mock.calls[0]?.[0] as string;
    const copiedLines = copied.split('\n');
    expect(copiedLines).toHaveLength(MAX_LOG_LINES);
    expect(copiedLines[0]).toBe('line-206');
    expect(copiedLines.at(-1)).toBe('line-1205');
  });
});
