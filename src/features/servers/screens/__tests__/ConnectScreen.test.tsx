// i18n-allow-cjk-file -- assertions read the zh-CN catalogue.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import { createPanelError } from '@/core/errors/catalogue';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as connectionApi from '../../api/connection';
import * as registryApi from '../../api/serverRegistry';
import { openServerSession } from '../../api/session';
import { ConnectScreen } from '../ConnectScreen';

const mockRouter = {
  back: jest.fn(),
  canGoBack: jest.fn(() => false),
  dismissTo: jest.fn(),
  navigate: jest.fn(),
  replace: jest.fn(),
};
jest.mock('../../api/session', () => {
  const openServerSession = jest.fn();
  return { openServerSession, openServerSessionForRecord: openServerSession };
});
let mockParams: { serverId?: string } = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => mockRouter,
}));

jest.mock('../../api/connection', () => {
  const actual = jest.requireActual('../../api/connection');
  return { ...actual, startConnection: jest.fn() };
});

jest.mock('../../api/serverRegistry', () => ({
  SERVERS_QUERY_KEY: ['servers', 'list'],
  clearDefaultServer: jest.fn(),
  createServer: jest.fn(),
  getServer: jest.fn(),
  loadServerSecrets: jest.fn(),
  saveServerSecrets: jest.fn(),
  setDefaultServer: jest.fn(),
  updateServer: jest.fn(),
  setDefault: jest.fn(),
  updateServerProbe: jest.fn(),
}));

const mockStartConnection = connectionApi.startConnection as jest.Mock;
const mockCreateServer = registryApi.createServer as jest.Mock;
const mockSaveSecrets = registryApi.saveServerSecrets as jest.Mock;
const mockUpdateProbe = registryApi.updateServerProbe as jest.Mock;
const mockUpdateServer = registryApi.updateServer as jest.Mock;
const mockGetServer = registryApi.getServer as jest.Mock;
const mockLoadSecrets = registryApi.loadServerSecrets as jest.Mock;
const t = i18n.t.bind(i18n);

interface FakeAttempt {
  session?: Record<string, string>;
  testConnection: jest.Mock;
  login: jest.Mock;
  submitMfa: jest.Mock;
  fetchCaptcha: jest.Mock;
}

function fakeAttempt(overrides: Partial<FakeAttempt> = {}): FakeAttempt {
  return {
    fetchCaptcha: jest.fn(),
    login: jest.fn(),
    session: { pcsrftoken: 'csrf-1', session: 's1' },
    submitMfa: jest.fn(),
    testConnection: jest.fn().mockResolvedValue({
      hostname: 'prod' + '-ecs-01',
      ok: true,
      panelVersion: 'v2.5.1',
    }),
    ...overrides,
  };
}

function record(overrides: Partial<ServerRecord> = {}): ServerRecord {
  return {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: 'https://panel.example.com:8443',
    id: 'srv-1',
    isDefault: false,
    name: 'Prod',
    ...overrides,
  };
}

let queryClient: QueryClient;

function renderScreen() {
  useThemeStore.setState({ mode: 'light' });
  queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  });
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <ConnectScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

function fillBase() {
  fireEvent.changeText(screen.getByTestId('connect-name-input'), 'Prod');
  fireEvent.changeText(
    screen.getByTestId('connect-endpoint-input'),
    'https://panel.example.com:8443',
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockRouter.canGoBack.mockReturnValue(false);
  mockCreateServer.mockResolvedValue(record());
  mockSaveSecrets.mockResolvedValue(undefined);
  mockUpdateProbe.mockResolvedValue(record());
  mockUpdateServer.mockResolvedValue(record({ isDefault: true }));
  mockStartConnection.mockReturnValue(fakeAttempt());
});

afterEach(() => {
  queryClient.clear();
});

describe('ConnectScreen — API-Key', () => {
  it('shows the version/hostname on success and saves the tested connection', async () => {
    renderScreen();
    fillBase();
    fireEvent.changeText(screen.getByTestId('connect-api-key-input'), 'key-123');

    fireEvent.press(screen.getByTestId('connect-test'));

    expect(await screen.findByTestId('connection-result')).toHaveTextContent(/连接成功/);
    expect(screen.getByTestId('connection-result')).toHaveTextContent(/v2\.5\.1/);
    expect(screen.getByTestId('connection-result')).toHaveTextContent(
      new RegExp('prod' + '-ecs-01'),
    );
    expect(mockStartConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: 'key-123',
        authMode: 'api-key',
        endpoint: expect.objectContaining({ allowSelfSigned: false, port: 8443 }),
      }),
    );

    fireEvent.press(screen.getByTestId('connect-save'));

    await waitFor(() => {
      expect(mockCreateServer).toHaveBeenCalledWith(
        expect.objectContaining({
          authMode: 'api-key',
          endpoint: 'https://panel.example.com:8443',
          name: 'Prod',
        }),
        { isDefault: false },
      );
    });
    expect(mockSaveSecrets).toHaveBeenCalledWith('srv-1', { apiKey: 'key-123' });
    expect(mockUpdateProbe).toHaveBeenCalledWith('srv-1', {
      hostname: 'prod' + '-ecs-01',
      panelVersion: 'v2.5.1',
    });
    expect(mockRouter.dismissTo).toHaveBeenCalledWith({
      params: { serverId: 'srv-1' },
      pathname: '/(tabs)/overview',
    });
    expect(mockRouter.navigate).not.toHaveBeenCalled();
  });

  it('shows the TLS failure and sends the self-signed opt-in after toggling', async () => {
    mockStartConnection.mockReturnValue(
      fakeAttempt({
        testConnection: jest.fn().mockResolvedValue({
          error: createPanelError({ kind: 'tls' }),
          ok: false,
        }),
      }),
    );
    renderScreen();
    fillBase();
    fireEvent.changeText(screen.getByTestId('connect-api-key-input'), 'key-123');

    fireEvent(screen.getByTestId('connect-allow-self-signed'), 'valueChange', true);
    expect(screen.getByTestId('self-signed-warning')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('connect-test'));

    expect(await screen.findByTestId('connection-result')).toHaveTextContent(/证书不受信任/);
    expect(mockStartConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: expect.objectContaining({ allowSelfSigned: true }),
      }),
    );
  });

  it('keeps the form usable when save fails', async () => {
    mockCreateServer.mockRejectedValue(new Error('disk full'));
    renderScreen();
    fillBase();
    fireEvent.changeText(screen.getByTestId('connect-api-key-input'), 'key-123');
    fireEvent.press(screen.getByTestId('connect-test'));
    await screen.findByTestId('connection-result');

    fireEvent.press(screen.getByTestId('connect-save'));

    expect(await screen.findByText(t('servers.connect.errors.saveFailed'))).toBeOnTheScreen();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockRouter.navigate).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });
});

describe('ConnectScreen — password', () => {
  it('walks captcha then MFA and persists the session', async () => {
    const attempt = fakeAttempt({
      login: jest
        .fn()
        .mockResolvedValueOnce({
          challenge: { captchaId: 'c1', image: 'data:image/png;base64,QQ==' },
          status: 'captcha',
        })
        .mockResolvedValueOnce({ status: 'mfa' }),
      submitMfa: jest.fn().mockResolvedValue({
        result: { hostname: 'prod', ok: true, panelVersion: 'v2.5.1' },
        status: 'ok',
      }),
    });
    mockStartConnection.mockReturnValue(attempt);
    renderScreen();
    fillBase();
    fireEvent.press(screen.getByTestId('auth-mode-password'));
    fireEvent.changeText(screen.getByTestId('connect-username-input'), 'admin');
    fireEvent.changeText(screen.getByTestId('connect-password-input'), 'pw');

    fireEvent.press(screen.getByTestId('connect-test'));

    expect(await screen.findByTestId('challenge-dialog-code-input')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('challenge-dialog-code-input'), '1234');
    fireEvent.press(screen.getByTestId('challenge-dialog-confirm'));

    expect(await screen.findByText(t('servers.connect.mfa.description'))).toBeOnTheScreen();
    expect(attempt.login).toHaveBeenLastCalledWith({ captchaCode: '1234' });

    fireEvent.changeText(screen.getByTestId('challenge-dialog-code-input'), '123456');
    fireEvent.press(screen.getByTestId('challenge-dialog-confirm'));

    expect(await screen.findByTestId('connection-result')).toHaveTextContent(/v2\.5\.1/);
    expect(attempt.submitMfa).toHaveBeenCalledWith('123456');

    fireEvent.press(screen.getByTestId('connect-save'));
    await waitFor(() => {
      expect(mockSaveSecrets).toHaveBeenCalledWith('srv-1', {
        login: { password: 'pw', username: 'admin' },
        session: { pcsrftoken: 'csrf-1', session: 's1' },
      });
    });
  });

  it('validates credentials before creating an attempt', async () => {
    renderScreen();
    fillBase();
    fireEvent.press(screen.getByTestId('auth-mode-password'));

    fireEvent.press(screen.getByTestId('connect-test'));

    expect(await screen.findByText(t('servers.connect.errors.usernameRequired'))).toBeOnTheScreen();
    expect(mockStartConnection).not.toHaveBeenCalled();
  });
});

describe('ConnectScreen — edit', () => {
  it('replaces the edited session and discards only its previous endpoint data', async () => {
    mockParams = { serverId: 'srv-1' };
    mockGetServer.mockResolvedValue(record());
    mockLoadSecrets.mockResolvedValue({ apiKey: 'saved' });
    const updated = record({ endpoint: 'https://new.example.com' });
    mockUpdateProbe.mockResolvedValue(updated);
    (openServerSession as jest.Mock).mockResolvedValue({ endpoint: updated.endpoint });
    renderScreen();
    await waitFor(() => expect(screen.getByTestId('connect-name-input').props.value).toBe('Prod'));
    queryClient.setDefaultOptions({ queries: { gcTime: Infinity, retry: false } });
    queryClient.setQueryData(['srv-1', 'session'], { endpoint: record().endpoint });
    queryClient.setQueryData(['srv-1', 'containers'], ['old-container']);
    queryClient.setQueryData(['srv-2', 'containers'], ['other-container']);
    fireEvent.changeText(screen.getByTestId('connect-endpoint-input'), updated.endpoint);
    fireEvent.press(screen.getByTestId('connect-save'));
    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalled());
    expect(queryClient.getQueryData(['srv-1', 'session'])).toEqual({ endpoint: updated.endpoint });
    expect(queryClient.getQueryData(['srv-1', 'record'])).toEqual(updated);
    expect(queryClient.getQueryData(['srv-1', 'containers'])).toBeUndefined();
    expect(queryClient.getQueryData(['srv-2', 'containers'])).toEqual(['other-container']);
  });

  it('loads the saved server, reuses the stored API-Key and updates in place', async () => {
    mockParams = { serverId: 'srv-1' };
    mockGetServer.mockResolvedValue(record({ isDefault: true, name: 'Prod' }));
    mockLoadSecrets.mockResolvedValue({ apiKey: 'stored-key' });
    const attempt = fakeAttempt();
    mockStartConnection.mockReturnValue(attempt);
    renderScreen();

    await waitFor(() => {
      expect(screen.getByTestId('connect-name-input').props.value).toBe('Prod');
    });
    expect(screen.getByTestId('connect-api-key-input').props.value).toBe('');

    fireEvent.press(screen.getByTestId('connect-test'));

    await screen.findByTestId('connection-result');
    expect(mockStartConnection).toHaveBeenCalledWith(
      expect.objectContaining({ apiKey: 'stored-key', authMode: 'api-key' }),
    );

    fireEvent.press(screen.getByTestId('connect-save'));
    await waitFor(() => {
      expect(mockUpdateServer).toHaveBeenCalledWith(
        'srv-1',
        expect.objectContaining({ name: 'Prod' }),
      );
    });
    expect(mockCreateServer).not.toHaveBeenCalled();
    expect(mockSaveSecrets).toHaveBeenCalledWith('srv-1', { apiKey: 'stored-key' });
  });
});
