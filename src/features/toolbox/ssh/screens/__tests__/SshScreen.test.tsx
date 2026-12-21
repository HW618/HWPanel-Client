// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as sshApi from '../../api/ssh';
import type { SshStatus } from '../../api/types';
import { SshScreen } from '../SshScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const params = { serverId: 'srv-1' };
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

jest.mock('../../api/ssh', () => ({
  ...jest.requireActual('../../api/ssh'),
  fetchRecentSshLogins: jest.fn(),
  fetchSshStatus: jest.fn(),
  operateSshService: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockListServers = registryApi.listServers as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockStatus = sshApi.fetchSshStatus as jest.Mock;
const mockLogins = sshApi.fetchRecentSshLogins as jest.Mock;
const mockOperate = sshApi.operateSshService as jest.Mock;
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

function status(overrides: Partial<SshStatus> = {}): SshStatus {
  return {
    autoStart: true,
    currentUser: 'root',
    isActive: true,
    isExist: true,
    listenAddress: '',
    message: '',
    passwordAuthentication: 'yes',
    permitRootLogin: 'yes',
    port: '22',
    pubkeyAuthentication: 'yes',
    useDNS: 'yes',
    ...overrides,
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
        <DangerConfirmProvider>
          <QueryClientProvider client={queryClient}>
            <SshScreen />
          </QueryClientProvider>
        </DangerConfirmProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetServer.mockResolvedValue(server());
  mockListServers.mockResolvedValue([server()]);
  mockOpenSession.mockResolvedValue({ request: jest.fn() });
  mockStatus.mockResolvedValue(status());
  mockLogins.mockResolvedValue({ items: [], total: 0 });
  mockOperate.mockResolvedValue(undefined);
});

describe('SshScreen', () => {
  it('shows service, auth and recent logins read-only', async () => {
    renderScreen();

    expect(await screen.findByTestId('ssh-status-label')).toHaveTextContent(
      t('toolbox.ssh.running'),
    );
    expect(screen.getByTestId('ssh-port')).toHaveTextContent(/22/);
    expect(screen.getByTestId('ssh-listen-address')).toHaveTextContent(
      new RegExp(t('toolbox.ssh.notSpecified')),
    );
    expect(screen.getByTestId('ssh-pubkey')).toHaveTextContent(
      new RegExp(t('toolbox.ssh.on')),
    );
    expect(screen.getByTestId('ssh-root-login')).toHaveTextContent(
      new RegExp(t('toolbox.ssh.on')),
    );

    expect(await screen.findByTestId('ssh-logins-empty')).toBeTruthy();
    expect(screen.getByTestId('ssh-op-port')).toBeDisabled();
    expect(screen.getByTestId('ssh-op-pubkey')).toBeDisabled();
    expect(screen.getByTestId('ssh-op-config')).toBeDisabled();
    expect(screen.getByTestId('ssh-service-stop')).toBeTruthy();
    expect(screen.queryByTestId('ssh-op-stop')).toBeNull();
  });

  it('stops the service after confirmation and reads the status back', async () => {
    renderScreen();
    await screen.findByTestId('ssh-service-stop');

    fireEvent.press(screen.getByTestId('ssh-service-stop'));
    fireEvent.press(await screen.findByTestId('danger-confirm-confirm'));

    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith(expect.anything(), 'stop'),
    );
  });

  it('offers a start action when sshd is stopped', async () => {
    mockStatus.mockResolvedValue(status({ isActive: false }));
    renderScreen();

    const start = await screen.findByTestId('ssh-service-start');
    fireEvent.press(start);

    await waitFor(() =>
      expect(mockOperate).toHaveBeenCalledWith(expect.anything(), 'start'),
    );
  });

  it('does not render auth values when sshd is missing', async () => {
    mockStatus.mockResolvedValue(
      status({
        isActive: false,
        isExist: false,
        message: 'open /etc/ssh/sshd_config: no such file or directory',
      }),
    );
    renderScreen();

    expect(await screen.findByTestId('ssh-status-label')).toHaveTextContent(
      t('toolbox.ssh.unavailable'),
    );
    expect(screen.getByTestId('ssh-missing')).toBeTruthy();
    expect(screen.getByTestId('ssh-message')).toHaveTextContent(
      /open \/etc\/ssh\/sshd_config/,
    );
    expect(screen.queryByTestId('ssh-auth')).toBeNull();
    expect(screen.queryByTestId('ssh-auto-start')).toBeNull();
    expect(screen.queryByTestId('ssh-port')).toBeNull();
    expect(screen.queryByTestId('ssh-listen-address')).toBeNull();
    expect(screen.queryByTestId('ssh-current-user')).toBeNull();
    expect(screen.queryByTestId('ssh-service-start')).toBeNull();
    expect(screen.queryByTestId('ssh-service-stop')).toBeNull();
    expect(screen.queryByTestId('ssh-disabled-ops')).toBeNull();
  });

  it('renders recent login rows and links to the log centre', async () => {
    mockLogins.mockResolvedValue({
      items: [
        {
          address: '192.168.139.3',
          area: 'Intranet',
          authMode: '',
          date: '2026 Dec 2 00:11:57',
          id: '1',
          port: '54336',
          status: 'Failed',
          user: 'ssh-probe',
        },
      ],
      total: 1,
    });
    renderScreen();

    expect(await screen.findByText('ssh-probe')).toBeTruthy();
    expect(screen.getByText(t('toolbox.ssh.failed'))).toBeTruthy();

    fireEvent.press(screen.getByTestId('ssh-view-all'));
    expect(mockNavigate).toHaveBeenCalledWith({
      params: { serverId: 'srv-1', source: 'ssh-login' },
      pathname: '/(tabs)/logs',
    });
  });

  it('hands a failed login source IP to the Fail2ban blacklist', async () => {
    mockLogins.mockResolvedValue({
      items: [
        {
          address: '203.0.113.42',
          area: 'Public',
          authMode: 'password',
          date: '2026 Dec 2 00:11:57',
          id: '1',
          port: '54336',
          status: 'Failed',
          user: 'root',
        },
      ],
      total: 1,
    });
    renderScreen();

    fireEvent.press(await screen.findByTestId('ssh-ban-203.0.113.42'));

    expect(mockPush).toHaveBeenCalledWith({
      params: { addIp: '203.0.113.42', serverId: 'srv-1' },
      pathname: '/toolbox/fail2ban',
    });
  });

  it('reports a status load failure with retry', async () => {
    mockStatus.mockRejectedValue(new Error('boom'));
    renderScreen();

    expect(await screen.findByTestId('ssh-error')).toBeTruthy();
    expect(screen.getByText(t('toolbox.retry'))).toBeTruthy();
    await waitFor(() => expect(mockStatus).toHaveBeenCalled());
    expect(screen.getAllByText(t('toolbox.ssh.loadError')).length).toBeGreaterThan(0);
  });
});
