// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui/DangerConfirmProvider';
import { METRICS } from '@/core/ui/__tests__/helpers';

import { AiSettingsScreen } from '../AiSettingsScreen';

import * as mcp from '@/features/ai/api/mcp';
import * as model from '@/features/ai/api/model';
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
  deleteModelKey: jest.fn(),
  loadMcpSettings: jest.fn(),
  loadMcpToken: jest.fn(),
  loadModelKey: jest.fn(),
  loadModelSettings: jest.fn(),
  saveMcpSettings: jest.fn(),
  saveMcpToken: jest.fn(),
  saveModelKey: jest.fn(),
  saveModelSettings: jest.fn(),
}));

jest.mock('@/features/ai/api/mcp', () => ({
  ...jest.requireActual('@/features/ai/api/mcp'),
  mcpHandshake: jest.fn(),
}));

jest.mock('@/features/ai/api/model', () => ({
  ...jest.requireActual('@/features/ai/api/model'),
  chatCompletion: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockListServers = registryApi.listServers as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockLoadModel = settings.loadModelSettings as jest.Mock;
const mockLoadKey = settings.loadModelKey as jest.Mock;
const mockSaveModel = settings.saveModelSettings as jest.Mock;
const mockSaveKey = settings.saveModelKey as jest.Mock;
const mockDeleteKey = settings.deleteModelKey as jest.Mock;
const mockLoadMcp = settings.loadMcpSettings as jest.Mock;
const mockLoadToken = settings.loadMcpToken as jest.Mock;
const mockSaveMcp = settings.saveMcpSettings as jest.Mock;
const mockSaveToken = settings.saveMcpToken as jest.Mock;
const mockHandshake = mcp.mcpHandshake as jest.Mock;
const mockChat = model.chatCompletion as jest.Mock;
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
          <DangerConfirmProvider>
            <AiSettingsScreen />
          </DangerConfirmProvider>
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
  mockLoadModel.mockResolvedValue({ baseUrl: 'https://model.example/v1', modelId: 'm1' });
  mockLoadKey.mockResolvedValue('saved-key');
  mockLoadMcp.mockResolvedValue(null);
  mockLoadToken.mockResolvedValue(null);
  mockSaveModel.mockResolvedValue(undefined);
  mockSaveKey.mockResolvedValue(undefined);
  mockDeleteKey.mockResolvedValue(undefined);
  mockSaveMcp.mockResolvedValue(undefined);
  mockSaveToken.mockResolvedValue(undefined);
});

describe('AiSettingsScreen', () => {
  it('loads saved model settings and shows the session-only MCP note for API keys', async () => {
    renderScreen();

    expect(await screen.findByDisplayValue('https://model.example/v1')).toBeTruthy();
    expect(screen.getByDisplayValue('m1')).toBeTruthy();
    expect(screen.getByTestId('ai-mcp-session-note')).toBeTruthy();
    expect(screen.getByTestId('ai-clear-key')).toBeTruthy();
  });

  it('saves model settings and a newly typed key', async () => {
    renderScreen();
    await screen.findByTestId('ai-model-card');

    fireEvent.changeText(screen.getByTestId('ai-model-id-input'), 'm2');
    fireEvent.changeText(screen.getByTestId('ai-api-key-input'), 'new-key');
    fireEvent.press(screen.getByTestId('ai-save-model'));

    await waitFor(() =>
      expect(mockSaveModel).toHaveBeenCalledWith({
        baseUrl: 'https://model.example/v1',
        modelId: 'm2',
      }),
    );
    expect(mockSaveKey).toHaveBeenCalledWith('new-key');
  });

  it('tests the model and reports latency', async () => {
    mockChat.mockResolvedValue({ content: '', toolCalls: [] });
    renderScreen();
    await screen.findByTestId('ai-model-card');

    fireEvent.press(screen.getByTestId('ai-test-model'));
    expect(await screen.findByTestId('ai-model-ok')).toBeTruthy();
    expect(mockChat).toHaveBeenCalledWith(
      expect.objectContaining({ maxTokens: 1, modelId: 'm1' }),
    );
  });

  it('tests MCP and lists the returned tools', async () => {
    mockHandshake.mockResolvedValue({
      protocolVersion: '2025-03-26',
      serverName: '1Panel MCP',
      sessionId: 's1',
      tools: [
        { description: 'nodes', inputSchema: {}, name: 'list_nodes' },
        { description: 'sites', inputSchema: {}, name: 'list_websites' },
      ],
    });
    renderScreen();
    await screen.findByTestId('ai-mcp-card');

    fireEvent.changeText(screen.getByTestId('ai-mcp-endpoint-input'), 'http://panel/mcp');
    fireEvent.changeText(screen.getByTestId('ai-mcp-token-input'), 'token');
    fireEvent.press(screen.getByTestId('ai-test-mcp'));

    expect(await screen.findByTestId('ai-mcp-ok')).toHaveTextContent(/1Panel MCP/);
    expect(screen.getByTestId('ai-mcp-tools')).toHaveTextContent(/list_nodes/);
    expect(mockHandshake).toHaveBeenCalledWith('http://panel/mcp', 'token');
  });

  it('clears the model key only after the danger confirm', async () => {
    renderScreen();
    await screen.findByTestId('ai-clear-key');
    fireEvent.press(screen.getByTestId('ai-clear-key'));

    await waitFor(() => expect(screen.getAllByText(t('ai.clearKeyTitle')).length).toBeGreaterThan(0));
    expect(mockDeleteKey).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('danger-confirm-confirm'));
    await waitFor(() => expect(mockDeleteKey).toHaveBeenCalledTimes(1));
  });
});
