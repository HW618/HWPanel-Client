// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as cleanApi from '../../api/clean';
import type { CleanData, ToolboxScan } from '../../api/types';
import { normalizeScan } from '../../scan';
import { useToolboxStore } from '../../store';
import { DiskCleanScreen } from '../DiskCleanScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const params = { serverId: 'srv-1' };
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => params,
  useRouter: () => ({ back: mockBack, push: mockPush, replace: mockReplace }),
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

jest.mock('../../api/clean', () => ({
  cleanToolbox: jest.fn(),
  scanToolbox: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockListServers = registryApi.listServers as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockScan = cleanApi.scanToolbox as jest.Mock;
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

function scanData(): ToolboxScan {
  const data: CleanData = {
    backupClean: [
      {
        canDelete: true,
        children: null,
        id: 'b1',
        isCheck: true,
        isRecommend: false,
        label: 'backup dir',
        name: 'backup',
        size: 5 * 1024 ** 3,
        type: 'backup',
      },
    ],
    containerClean: null,
    downloadClean: null,
    systemClean: [
      {
        canDelete: true,
        children: null,
        id: 'u1',
        isCheck: true,
        isRecommend: false,
        label: 'upgrade package',
        name: 'upgrade.tar.gz',
        size: 2 * 1024 ** 3,
        type: 'upgrade',
      },
      {
        canDelete: false,
        children: null,
        id: 'o1',
        isCheck: true,
        isRecommend: false,
        label: 'old panel files',
        name: '1panel_original',
        size: 1024 ** 3,
        type: '1panel_original',
      },
    ],
    systemLogClean: null,
    uploadClean: null,
  };
  return normalizeScan(data);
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
          <DiskCleanScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

/** Waits for the server + session queries, then returns the scan button. */
async function readyToScan() {
  await screen.findAllByText('Test panel');
  await waitFor(() => expect(mockOpenSession).toHaveBeenCalled());
  await act(async () => {});
  return screen.getByTestId('toolbox-scan');
}

beforeEach(() => {
  jest.clearAllMocks();
  useToolboxStore.setState({
    lastRun: null,
    scan: null,
    selectedKeys: [],
    serverId: null,
    status: 'idle',
  });
  mockGetServer.mockResolvedValue(server());
  mockListServers.mockResolvedValue([server()]);
  mockOpenSession.mockResolvedValue({ request: jest.fn() });
  mockScan.mockResolvedValue(scanData());
});

describe('DiskCleanScreen', () => {
  it('scans on demand and starts with nothing selected', async () => {
    renderScreen();
    fireEvent.press(await readyToScan());

    expect(await screen.findByTestId('toolbox-summary-text')).toHaveTextContent(
      t('toolbox.summary', { count: 1, size: '2.0 GB' }),
    );
    expect(screen.getByTestId('toolbox-item-upgrade|upgrade.tar.gz')).toBeTruthy();
    expect(screen.getByTestId('toolbox-preview')).toBeDisabled();
  });

  it('shows locked categories without selection controls', async () => {
    renderScreen();
    fireEvent.press(await readyToScan());

    expect(await screen.findByTestId('toolbox-locked')).toBeTruthy();
    expect(screen.getByTestId('toolbox-locked-files-backup')).toBeTruthy();
    expect(screen.getByTestId('toolbox-locked-panelFiles-1panel_original')).toBeTruthy();
    expect(screen.queryByTestId('toolbox-item-backup|backup')).toBeNull();
  });

  it('enables the preview bar only after selecting an item', async () => {
    renderScreen();
    fireEvent.press(await readyToScan());
    fireEvent.press(await screen.findByTestId('toolbox-item-upgrade|upgrade.tar.gz'));

    const preview = screen.getByTestId('toolbox-preview');
    expect(preview).not.toBeDisabled();
    expect(preview).toHaveTextContent(t('toolbox.previewWith', { count: 1, size: '2.0 GB' }));

    fireEvent.press(preview);
    expect(mockPush).toHaveBeenCalledWith({
      params: { serverId: 'srv-1' },
      pathname: '/toolbox/clean/preview',
    });
  });

  it('reports scan failure and stays on the idle state', async () => {
    mockScan.mockRejectedValueOnce(new Error('boom'));
    renderScreen();
    fireEvent.press(await readyToScan());

    expect(await screen.findByTestId('toolbox-error')).toBeTruthy();
    expect(useToolboxStore.getState().status).toBe('idle');
    expect(screen.getByText(t('toolbox.retry'))).toBeTruthy();
  });
});
