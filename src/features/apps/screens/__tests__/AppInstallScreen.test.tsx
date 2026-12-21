// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { METRICS } from '@/core/ui/__tests__/helpers';

import * as appsApi from '../../api/apps';
import type { AppDetail } from '../../api/types';
import { AppInstallScreen } from '../AppInstallScreen';

import * as registryApi from '@/features/servers/api/serverRegistry';
import * as sessionApi from '@/features/servers/api/session';

const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockRandomUUID = jest.fn(() => 'task-uuid');

jest.mock('expo-crypto', () => ({
  randomUUID: () => mockRandomUUID(),
}));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({
    appId: '23',
    key: 'openresty',
    name: 'OpenResty',
    serverId: 'srv-1',
    version: '1.25.3',
  }),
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

jest.mock('../../api/apps', () => ({
  ...jest.requireActual('../../api/apps'),
  checkAppName: jest.fn(),
  fetchAppDetail: jest.fn(),
  fetchAppVersions: jest.fn(),
  installApp: jest.fn(),
}));

const mockGetServer = registryApi.getServer as jest.Mock;
const mockOpenSession = sessionApi.openServerSession as jest.Mock;
const mockCheckName = appsApi.checkAppName as jest.Mock;
const mockInstall = appsApi.installApp as jest.Mock;
const mockFetchDetail = appsApi.fetchAppDetail as jest.Mock;
const mockFetchVersions = appsApi.fetchAppVersions as jest.Mock;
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

function detail(): AppDetail {
  return {
    appId: 23,
    dockerCompose: '',
    formFields: [
      {
        defaultValue: '80',
        envKey: 'PANEL_APP_PORT_HTTP',
        label: 'HTTP 端口',
        random: false,
        required: true,
        rule: '',
        type: 'number',
        values: null,
      },
      {
        defaultValue: '',
        envKey: 'PANEL_DB_ROOT_PASSWORD',
        label: 'root 密码',
        random: false,
        required: true,
        rule: '',
        type: 'password',
        values: null,
      },
      {
        defaultValue: 'mysql',
        envKey: 'PANEL_DB_TYPE',
        label: '数据库类型',
        random: false,
        required: false,
        rule: '',
        type: 'select',
        values: [
          { label: 'MySQL', value: 'mysql' },
          { label: 'MariaDB', value: 'mariadb' },
        ],
      },
    ],
    hostMode: false,
    id: 183,
    version: '1.25.3',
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
          <AppInstallScreen />
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetServer.mockResolvedValue(record());
  mockOpenSession.mockResolvedValue({});
  mockFetchVersions.mockResolvedValue(['1.25.3']);
  mockFetchDetail.mockResolvedValue(detail());
  mockCheckName.mockResolvedValue(false);
  mockInstall.mockResolvedValue('task-uuid');
});

describe('AppInstallScreen', () => {
  it('renders the dynamic form with panel defaults', async () => {
    renderScreen();

    expect(await screen.findByDisplayValue('openresty')).toBeOnTheScreen();
    expect(screen.getByTestId('app-install-field-PANEL_APP_PORT_HTTP-input')).toHaveDisplayValue(
      '80',
    );
    expect(screen.getByTestId('app-install-field-PANEL_DB_TYPE-mysql')).toBeOnTheScreen();
  });

  it('blocks submission with inline errors for empty required fields', async () => {
    renderScreen();
    await screen.findByDisplayValue('openresty');

    fireEvent.press(screen.getByTestId('app-install-submit'));

    expect(
      await screen.findByText(t('apps.install.required', { label: 'root 密码' })),
    ).toBeOnTheScreen();
    expect(mockInstall).not.toHaveBeenCalled();
    expect(mockCheckName).not.toHaveBeenCalled();
  });

  it('rejects an invalid instance name', async () => {
    renderScreen();
    await screen.findByDisplayValue('openresty');

    fireEvent.changeText(screen.getByTestId('app-install-name-input'), '-bad name');
    fireEvent.press(screen.getByTestId('app-install-submit'));

    expect(await screen.findByText(t('apps.install.nameInvalid'))).toBeOnTheScreen();
    expect(mockInstall).not.toHaveBeenCalled();
  });

  it('surfaces a duplicate instance name from the panel', async () => {
    mockCheckName.mockResolvedValue(true);
    renderScreen();
    await screen.findByDisplayValue('openresty');

    fireEvent.changeText(
      screen.getByTestId('app-install-field-PANEL_DB_ROOT_PASSWORD-input'),
      's3cret',
    );
    fireEvent.press(screen.getByTestId('app-install-submit'));

    expect(await screen.findByText(t('apps.install.nameExists'))).toBeOnTheScreen();
    expect(mockInstall).not.toHaveBeenCalled();
  });

  it('installs with a generated taskID and opens the progress page', async () => {
    renderScreen();
    await screen.findByDisplayValue('openresty');

    fireEvent.changeText(
      screen.getByTestId('app-install-field-PANEL_DB_ROOT_PASSWORD-input'),
      's3cret',
    );
    fireEvent.press(screen.getByTestId('app-install-submit'));

    await waitFor(() =>
      expect(mockInstall).toHaveBeenCalledWith(expect.anything(), {
        appDetailId: 183,
        name: 'openresty',
        params: {
          PANEL_APP_PORT_HTTP: '80',
          PANEL_DB_ROOT_PASSWORD: 's3cret',
          PANEL_DB_TYPE: 'mysql',
        },
        taskId: 'task-uuid',
      }),
    );
    expect(mockCheckName).toHaveBeenCalledWith(expect.anything(), 'openresty', 'openresty');
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/(tabs)/apps/tasks/[taskId]',
      params: { appName: 'openresty', serverId: 'srv-1', taskId: 'task-uuid' },
    });
  });

  it('keeps the user on the form when installation fails', async () => {
    mockInstall.mockRejectedValue(new Error('nope'));
    renderScreen();
    await screen.findByDisplayValue('openresty');

    fireEvent.changeText(
      screen.getByTestId('app-install-field-PANEL_DB_ROOT_PASSWORD-input'),
      's3cret',
    );
    fireEvent.press(screen.getByTestId('app-install-submit'));

    expect(await screen.findByTestId('app-install-submit-error')).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
