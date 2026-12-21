// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as fail2banApi from '../../api/fail2ban';
import type { Fail2banBase, Fail2banListKind } from '../../api/types';
import { Fail2banScreen } from '../Fail2banScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const params: { serverId: string; addIp?: string } = { serverId: 'srv-1' };
const mockBack = jest.fn();
const mockNavigate = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => params,
  useRouter: () => ({
    back: mockBack,
    navigate: mockNavigate,
    push: mockPush,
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

jest.mock('../../api/fail2ban', () => ({
  ...jest.requireActual('../../api/fail2ban'),
  fetchFail2banBase: jest.fn(),
  fetchFail2banList: jest.fn(),
  operateFail2banService: jest.fn(),
  setFail2banList: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockListServers = registryApi.listServers as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockBase = fail2banApi.fetchFail2banBase as jest.Mock;
const mockList = fail2banApi.fetchFail2banList as jest.Mock;
const mockSet = fail2banApi.setFail2banList as jest.Mock;
const mockOperate = fail2banApi.operateFail2banService as jest.Mock;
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

function base(overrides: Partial<Fail2banBase> = {}): Fail2banBase {
  return {
    banAction: 'iptables-allports',
    banTime: '600',
    findTime: '300',
    isActive: true,
    isEnable: true,
    isExist: true,
    logPath: '/var/log/auth.log',
    maxRetry: 5,
    port: 22,
    version: '1.0.2',
    ...overrides,
  };
}

function lists(): Record<Fail2banListKind, string[]> {
  return { banned: ['203.0.113.9'], ignore: ['127.0.0.1'] };
}

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  });
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <DangerConfirmProvider>
          <QueryClientProvider client={queryClient}>
            <Fail2banScreen />
          </QueryClientProvider>
        </DangerConfirmProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  delete params.addIp;
  mockGetServer.mockResolvedValue(server());
  mockListServers.mockResolvedValue([server()]);
  mockOpenSession.mockResolvedValue({ request: jest.fn() });
  mockBase.mockResolvedValue(base());
  const current = lists();
  mockList.mockImplementation((_session: unknown, kind: Fail2banListKind) =>
    Promise.resolve(current[kind]),
  );
  mockSet.mockResolvedValue(undefined);
  mockOperate.mockResolvedValue(undefined);
});

describe('Fail2banScreen', () => {
  it('shows service status and both lists with counts', async () => {
    renderScreen();

    expect(await screen.findByTestId('fail2ban-status')).toHaveTextContent(
      t('toolbox.fail2ban.running'),
    );
    expect(screen.getByTestId('fail2ban-version')).toHaveTextContent(/1\.0\.2/);
    expect(screen.getByTestId('fail2ban-port')).toHaveTextContent(/22/);
    expect(await screen.findByTestId('fail2ban-row-203.0.113.9')).toBeTruthy();
    expect(screen.getByTestId('fail2ban-tabs-banned')).toHaveTextContent(
      `${t('toolbox.fail2ban.black')} 1`,
    );
    expect(screen.getByTestId('fail2ban-tabs-ignore')).toHaveTextContent(
      `${t('toolbox.fail2ban.white')} 1`,
    );
  });

  it('switches to the whitelist and adds a valid IP', async () => {
    renderScreen();
    await screen.findByTestId('fail2ban-row-203.0.113.9');

    fireEvent.press(screen.getByTestId('fail2ban-tabs-ignore'));
    expect(await screen.findByTestId('fail2ban-row-127.0.0.1')).toBeTruthy();

    fireEvent.press(screen.getByTestId('fail2ban-add'));
    fireEvent.changeText(screen.getByTestId('fail2ban-ip-input'), '198.51.100.7');
    fireEvent.press(screen.getByTestId('fail2ban-add-confirm'));
    fireEvent.press(await screen.findByTestId('danger-confirm-confirm'));

    await waitFor(() =>
      expect(mockSet).toHaveBeenCalledWith(expect.anything(), 'ignore', [
        '127.0.0.1',
        '198.51.100.7',
      ]),
    );
  });

  it('merges a concurrent blacklist entry instead of overwriting it', async () => {
    renderScreen();
    await screen.findByTestId('fail2ban-row-203.0.113.9');

    // Another admin bans an address after this screen's cached read. The
    // whole-list write must start from the fresh list, not the cache.
    const current = lists();
    current.banned.push('198.51.100.99');
    mockList.mockImplementation((_session: unknown, kind: Fail2banListKind) =>
      Promise.resolve([...current[kind]]),
    );

    fireEvent.press(screen.getByTestId('fail2ban-add'));
    fireEvent.changeText(screen.getByTestId('fail2ban-ip-input'), '198.51.100.7');
    fireEvent.press(screen.getByTestId('fail2ban-add-confirm'));
    fireEvent.press(await screen.findByTestId('danger-confirm-confirm'));

    await waitFor(() =>
      expect(mockSet).toHaveBeenCalledWith(expect.anything(), 'banned', [
        '203.0.113.9',
        '198.51.100.99',
        '198.51.100.7',
      ]),
    );
  });

  it('does not write when the add confirmation is cancelled', async () => {
    renderScreen();
    await screen.findByTestId('fail2ban-row-203.0.113.9');

    fireEvent.press(screen.getByTestId('fail2ban-add'));
    fireEvent.changeText(screen.getByTestId('fail2ban-ip-input'), '198.51.100.7');
    fireEvent.press(screen.getByTestId('fail2ban-add-confirm'));
    fireEvent.press(await screen.findByTestId('danger-confirm-cancel'));

    expect(mockSet).not.toHaveBeenCalled();
    expect(screen.getByTestId('fail2ban-add-sheet')).toBeOnTheScreen();
  });

  it('rejects an invalid address without writing', async () => {
    renderScreen();
    await screen.findByTestId('fail2ban-row-203.0.113.9');

    fireEvent.press(screen.getByTestId('fail2ban-add'));
    fireEvent.changeText(screen.getByTestId('fail2ban-ip-input'), '999.1.1.1');
    fireEvent.press(screen.getByTestId('fail2ban-add-confirm'));

    expect(await screen.findByText(t('toolbox.fail2ban.ipInvalid'))).toBeTruthy();
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('refuses an address that is already on the other list', async () => {
    renderScreen();
    await screen.findByTestId('fail2ban-row-203.0.113.9');

    fireEvent.press(screen.getByTestId('fail2ban-add'));
    fireEvent.changeText(screen.getByTestId('fail2ban-ip-input'), '127.0.0.1');
    fireEvent.press(screen.getByTestId('fail2ban-add-confirm'));

    expect(await screen.findByText(t('toolbox.fail2ban.ipOtherList'))).toBeTruthy();
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('removes an IP after confirmation and sends the remaining list', async () => {
    renderScreen();
    await screen.findByTestId('fail2ban-row-203.0.113.9');

    fireEvent.press(screen.getByTestId('fail2ban-remove-203.0.113.9'));
    fireEvent.press(await screen.findByTestId('danger-confirm-confirm'));

    await waitFor(() =>
      expect(mockSet).toHaveBeenCalledWith(expect.anything(), 'banned', []),
    );
  });

  it('explains when fail2ban is not installed and hides lists', async () => {
    mockBase.mockResolvedValue(base({ isActive: false, isExist: false, version: '-' }));
    renderScreen();

    expect(await screen.findByTestId('fail2ban-status')).toHaveTextContent(
      t('toolbox.fail2ban.notInstalled'),
    );
    expect(screen.getByTestId('fail2ban-missing')).toBeTruthy();
    expect(screen.queryByTestId('fail2ban-list')).toBeNull();
    expect(mockList).not.toHaveBeenCalled();
  });

  it('starts an inactive service and reads the status back', async () => {
    mockBase.mockResolvedValue(base({ isActive: false, version: '-' }));
    renderScreen();

    fireEvent.press(await screen.findByTestId('fail2ban-service-start'));
    await waitFor(() => expect(mockOperate).toHaveBeenCalledWith(expect.anything(), 'start'));
  });

  it('restarts an active service without stopping first', async () => {
    renderScreen();
    await screen.findByTestId('fail2ban-row-203.0.113.9');

    fireEvent.press(screen.getByTestId('fail2ban-service-restart'));

    await waitFor(() => expect(mockOperate).toHaveBeenCalledWith(expect.anything(), 'restart'));
  });

  it('toggles autostart through enable and disable', async () => {
    renderScreen();
    await screen.findByTestId('fail2ban-row-203.0.113.9');

    fireEvent(screen.getByTestId('fail2ban-auto-start-switch'), 'valueChange', false);
    await waitFor(() => expect(mockOperate).toHaveBeenCalledWith(expect.anything(), 'disable'));

    fireEvent(screen.getByTestId('fail2ban-auto-start-switch'), 'valueChange', true);
    await waitFor(() => expect(mockOperate).toHaveBeenCalledWith(expect.anything(), 'enable'));
  });

  it('prefills the blacklist sheet with an IP handed off from logs', async () => {
    params.addIp = '203.0.113.42';
    renderScreen();

    expect(await screen.findByTestId('fail2ban-add-sheet')).toBeOnTheScreen();
    expect(screen.getByTestId('fail2ban-ip-input')).toHaveDisplayValue('203.0.113.42');
  });
});
