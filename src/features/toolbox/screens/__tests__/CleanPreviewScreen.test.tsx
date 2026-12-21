// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui/DangerConfirmProvider';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as cleanApi from '../../api/clean';
import type { CleanData } from '../../api/types';
import { cleanItemKey, normalizeScan } from '../../scan';
import { useToolboxStore } from '../../store';
import { CleanPreviewScreen } from '../CleanPreviewScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const params = { serverId: 'srv-1' };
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
const mockClean = cleanApi.cleanToolbox as jest.Mock;
const t = i18n.t.bind(i18n);

const ITEM_KEY = cleanItemKey('upgrade', 'upgrade.tar.gz');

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

function scan() {
  const data: CleanData = {
    backupClean: null,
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
    ],
    systemLogClean: null,
    uploadClean: null,
  };
  return normalizeScan(data);
}

function emptyScan() {
  const data: CleanData = {
    backupClean: null,
    containerClean: null,
    downloadClean: null,
    systemClean: [],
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
          <DangerConfirmProvider>
            <CleanPreviewScreen />
          </DangerConfirmProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

async function ready() {
  await waitFor(() => expect(mockOpenSession).toHaveBeenCalled());
  await act(async () => {});
}

beforeEach(() => {
  jest.clearAllMocks();
  useToolboxStore.setState({
    lastRun: null,
    scan: scan(),
    selectedKeys: [ITEM_KEY],
    serverId: 'srv-1',
    status: 'results',
  });
  mockGetServer.mockResolvedValue(server());
  mockListServers.mockResolvedValue([server()]);
  mockOpenSession.mockResolvedValue({ request: jest.fn() });
  mockScan.mockResolvedValue(scan());
  mockClean.mockResolvedValue(undefined);
});

describe('CleanPreviewScreen', () => {
  it('lists the selection, expected size and starts unacknowledged', async () => {
    renderScreen();
    await ready();

    expect(screen.getByTestId('clean-preview-items')).toBeTruthy();
    expect(
      screen.getByText(t('toolbox.previewTotal', { count: 1, size: '2.0 GB' })),
    ).toBeTruthy();
    expect(screen.getByTestId('clean-preview-confirm')).toBeDisabled();
  });

  it('refuses a scan owned by another server', async () => {
    useToolboxStore.setState({ serverId: 'srv-other' });
    renderScreen();
    await ready();

    expect(screen.getByTestId('clean-preview-missing')).toBeTruthy();
    expect(screen.queryByTestId('clean-preview-items')).toBeNull();
    expect(mockClean).not.toHaveBeenCalled();
  });

  it('cleans only after acknowledgement plus the danger confirm', async () => {
    mockScan.mockResolvedValueOnce(scan()).mockResolvedValueOnce(emptyScan());
    renderScreen();
    await ready();

    fireEvent.press(screen.getByTestId('clean-preview-acknowledge'));
    fireEvent.press(screen.getByTestId('clean-preview-confirm'));

    expect(await screen.findByText(t('toolbox.confirmDialogTitle'))).toBeTruthy();
    expect(mockClean).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('danger-confirm-confirm'));

    await waitFor(() => expect(mockClean).toHaveBeenCalledTimes(1));
    expect(mockClean).toHaveBeenCalledWith(
      expect.anything(),
      [expect.objectContaining({ name: 'upgrade.tar.gz', size: 2 * 1024 ** 3 })],
    );
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        params: { serverId: 'srv-1' },
        pathname: '/toolbox/clean/result',
      }),
    );
    expect(useToolboxStore.getState().lastRun?.freedBytes).toBe(2 * 1024 ** 3);
  });

  it('skips items whose size changed between preview and submit', async () => {
    const changedData: CleanData = {
      backupClean: null,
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
          size: 1024 ** 3,
          type: 'upgrade',
        },
      ],
      systemLogClean: null,
      uploadClean: null,
    };
    mockScan
      .mockResolvedValueOnce(normalizeScan(changedData))
      .mockResolvedValueOnce(emptyScan());
    renderScreen();
    await ready();

    fireEvent.press(screen.getByTestId('clean-preview-acknowledge'));
    fireEvent.press(screen.getByTestId('clean-preview-confirm'));
    fireEvent.press(await screen.findByTestId('danger-confirm-confirm'));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        params: { serverId: 'srv-1' },
        pathname: '/toolbox/clean/result',
      }),
    );
    expect(mockClean).not.toHaveBeenCalled();
    expect(useToolboxStore.getState().lastRun?.changed.map((item) => item.name)).toEqual([
      'upgrade.tar.gz',
    ]);
  });

  it('cancelling never touches the panel', async () => {
    renderScreen();
    await ready();

    fireEvent.press(screen.getByTestId('clean-preview-cancel'));
    expect(mockBack).toHaveBeenCalled();
    expect(mockClean).not.toHaveBeenCalled();
    expect(mockScan).not.toHaveBeenCalled();
  });
});
