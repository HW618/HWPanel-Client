// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import { AiChatScreen } from '../AiChatScreen';

import * as agent from '@/features/ai/lib/agent';
import * as settings from '@/features/ai/settings/settings';
import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const params = { serverId: 'srv-1' };
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => params,
  useRouter: () => ({ back: jest.fn(), push: mockPush, replace: jest.fn() }),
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

jest.mock('@/features/ai/settings/settings', () => ({
  loadMcpSettings: jest.fn(),
  loadMcpToken: jest.fn(),
  loadModelKey: jest.fn(),
  loadModelSettings: jest.fn(),
}));

jest.mock('@/features/ai/lib/agent', () => ({
  ...jest.requireActual('@/features/ai/lib/agent'),
  runReadOnlyAgent: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockListServers = registryApi.listServers as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockModel = settings.loadModelSettings as jest.Mock;
const mockKey = settings.loadModelKey as jest.Mock;
const mockMcpSettings = settings.loadMcpSettings as jest.Mock;
const mockMcpToken = settings.loadMcpToken as jest.Mock;
const mockRun = agent.runReadOnlyAgent as jest.Mock;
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

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  });
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AiChatScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetServer.mockResolvedValue(server());
  mockListServers.mockResolvedValue([server()]);
  mockOpenSession.mockResolvedValue({ request: jest.fn() });
  mockModel.mockResolvedValue({ baseUrl: 'https://model.example/v1', modelId: 'm1' });
  mockKey.mockResolvedValue('key');
  mockMcpSettings.mockResolvedValue(null);
  mockMcpToken.mockResolvedValue(null);
  mockRun.mockResolvedValue({
    sessionId: '',
    text: '负载正常',
    toolExecutions: [],
    truncated: false,
  });
});

describe('AiChatScreen', () => {
  it('shows the setup card when no model is configured', async () => {
    mockModel.mockResolvedValue(null);
    renderScreen();

    expect(await screen.findByTestId('ai-setup')).toBeTruthy();
    expect(screen.getByText(t('ai.setupTitle'))).toBeTruthy();
  });

  it('asks for first-egress consent before sending', async () => {
    renderScreen();
    await screen.findByTestId('ai-empty');

    fireEvent.changeText(screen.getByTestId('ai-question-input'), '负载高吗');
    fireEvent.press(screen.getByTestId('ai-send'));

    expect(await screen.findByText(t('ai.consentTitle'))).toBeTruthy();
    expect(mockRun).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('ai-consent-allow'));
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('负载正常')).toBeTruthy();
  });

  it('sends directly after consent was granted', async () => {
    renderScreen();
    await screen.findByTestId('ai-empty');

    fireEvent.changeText(screen.getByTestId('ai-question-input'), 'q1');
    fireEvent.press(screen.getByTestId('ai-send'));
    fireEvent.press(await screen.findByTestId('ai-consent-allow'));
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));

    fireEvent.changeText(screen.getByTestId('ai-question-input'), 'q2');
    fireEvent.press(screen.getByTestId('ai-send'));
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(t('ai.consentTitle'))).toBeNull();
  });

  it('keeps send owned by the aborted run until it settles, then stop works again', async () => {
    const signals: AbortSignal[] = [];
    mockRun.mockImplementation(
      ({ signal }: { signal: AbortSignal }) =>
        new Promise((resolve) => {
          signals.push(signal);
          signal.addEventListener(
            'abort',
            () =>
              resolve({ sessionId: '', text: 'stale answer', toolExecutions: [], truncated: true }),
            { once: true },
          );
        }),
    );
    renderScreen();
    await screen.findByTestId('ai-empty');

    fireEvent.changeText(screen.getByTestId('ai-question-input'), 'q1');
    fireEvent.press(screen.getByTestId('ai-send'));
    fireEvent.press(await screen.findByTestId('ai-consent-allow'));
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));

    fireEvent.press(screen.getByTestId('ai-stop'));
    // The aborted run still owns the sending state until it settles, so the
    // next question cannot start underneath it.
    fireEvent.changeText(screen.getByTestId('ai-question-input'), 'q2');
    fireEvent.press(screen.getByTestId('ai-send'));
    expect(mockRun).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(screen.queryByTestId('ai-stop')).toBeNull());
    expect(screen.queryByText('stale answer')).toBeNull();

    fireEvent.press(screen.getByTestId('ai-send'));
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(2));

    fireEvent.press(screen.getByTestId('ai-stop'));
    expect(signals[1]?.aborted).toBe(true);
  });

  it('opens settings and audit from the header', async () => {
    renderScreen();
    await screen.findByTestId('ai-empty');

    fireEvent.press(screen.getByTestId('ai-chat-settings'));
    expect(mockPush).toHaveBeenCalledWith({
      params: { serverId: 'srv-1' },
      pathname: '/ai/settings',
    });

    fireEvent.press(screen.getByTestId('ai-chat-audit'));
    expect(mockPush).toHaveBeenCalledWith({
      params: { serverId: 'srv-1' },
      pathname: '/ai/audit',
    });
  });
});
