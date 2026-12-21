// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { i18n } from '@/core/i18n';
import { ThemeProvider, useThemeStore } from '@/core/theme';
import { DangerConfirmProvider } from '@/core/ui';
import { METRICS } from '@/core/ui/__tests__/helpers';
import * as logsApi from '@/features/logs/api/logs';
import type { SshLoginLog } from '@/features/logs/api/types';

import * as fail2banApi from '../../api/fail2ban';
import type { Fail2banBase, Fail2banListKind } from '../../api/types';
import { BatchBanSheet } from '../BatchBanSheet';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('@/features/servers/hooks/useServerSession', () => ({
  useServerSession: () => ({
    server: { id: 'srv-1', name: 'Test panel' },
    session: { request: jest.fn() },
  }),
}));

jest.mock('@/features/logs/api/logs', () => ({
  ...jest.requireActual('@/features/logs/api/logs'),
  fetchSshLoginLogs: jest.fn(),
}));

jest.mock('../../api/fail2ban', () => ({
  ...jest.requireActual('../../api/fail2ban'),
  fetchFail2banBase: jest.fn(),
  fetchFail2banList: jest.fn(),
  setFail2banList: jest.fn(),
}));

const mockBase = fail2banApi.fetchFail2banBase as jest.Mock;
const mockList = fail2banApi.fetchFail2banList as jest.Mock;
const mockSet = fail2banApi.setFail2banList as jest.Mock;
const mockSsh = logsApi.fetchSshLoginLogs as jest.Mock;
const t = i18n.t.bind(i18n);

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

function log(overrides: Partial<SshLoginLog> = {}): SshLoginLog {
  return {
    address: '',
    area: '',
    authMode: 'password',
    date: '',
    dateIso: '',
    id: 'id',
    port: '22',
    status: 'Failed',
    user: 'root',
    ...overrides,
  };
}

function failures(): SshLoginLog[] {
  return [
    log({ address: '203.0.113.42', date: '11:00', dateIso: '2026-12-07T11:00:00Z' }),
    log({ address: '203.0.113.42', date: '10:00', dateIso: '2026-12-07T10:00:00Z', user: 'admin' }),
    log({ address: '203.0.113.42', date: '09:00', dateIso: '2026-12-07T09:00:00Z' }),
    log({ address: '192.168.1.5', date: '11:10', dateIso: '2026-12-07T11:10:00Z' }),
    log({ address: '192.168.1.5', date: '11:11', dateIso: '2026-12-07T11:11:00Z' }),
    log({ address: '198.51.100.7', date: '11:20', dateIso: '2026-12-07T11:20:00Z' }),
    log({ address: '203.0.113.9', date: '11:30', dateIso: '2026-12-07T11:30:00Z' }),
    log({ address: '10.0.0.9', date: '11:40', dateIso: '2026-12-07T11:40:00Z' }),
  ];
}

function renderSheet() {
  useThemeStore.setState({ mode: 'light' });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  });
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <DangerConfirmProvider>
          <QueryClientProvider client={queryClient}>
            <BatchBanSheet onClose={jest.fn()} serverId="srv-1" visible />
          </QueryClientProvider>
        </DangerConfirmProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

async function confirmSelection() {
  fireEvent.press(screen.getByTestId('batch-select-all'));
  fireEvent.press(screen.getByTestId('batch-preview'));
  await screen.findByTestId('batch-summary');
  fireEvent.press(screen.getByTestId('batch-confirm'));
  fireEvent.press(await screen.findByTestId('danger-confirm-check-ack'));
  fireEvent.press(screen.getByTestId('danger-confirm-confirm'));
}

let currentBanned: string[] = [];
let currentIgnore: string[] = [];

beforeEach(() => {
  jest.clearAllMocks();
  currentBanned = ['203.0.113.9'];
  currentIgnore = ['127.0.0.0/8', '10.0.0.0/8'];
  mockBase.mockResolvedValue(base());
  mockSsh.mockResolvedValue({ items: failures(), total: 8 });
  mockList.mockImplementation((_session: unknown, kind: Fail2banListKind) =>
    Promise.resolve(kind === 'banned' ? [...currentBanned] : [...currentIgnore]),
  );
  mockSet.mockImplementation(
    (_session: unknown, kind: Fail2banListKind, ips: readonly string[]) => {
      if (kind === 'banned') {
        currentBanned = [...ips];
      }
      return Promise.resolve();
    },
  );
});

describe('BatchBanSheet', () => {
  it('loads candidates, tags blocked rows and leaves everything unchecked', async () => {
    renderSheet();

    expect(await screen.findByTestId('batch-candidates')).toBeOnTheScreen();
    expect(screen.getByTestId('batch-check-203.0.113.42').props.accessibilityState.checked).toBe(
      false,
    );
    expect(screen.getByTestId('batch-tag-203.0.113.9')).toHaveTextContent(
      t('toolbox.fail2ban.batch.tagBanned'),
    );
    expect(screen.getByTestId('batch-tag-10.0.0.9')).toHaveTextContent(
      t('toolbox.fail2ban.batch.tagWhitelist'),
    );
    expect(screen.getByTestId('batch-tag-192.168.1.5')).toHaveTextContent(
      t('toolbox.fail2ban.batch.tagPrivate'),
    );
    expect(screen.getByTestId('batch-check-203.0.113.9')).toBeDisabled();
    expect(screen.getByTestId('batch-check-10.0.0.9')).toBeDisabled();
    expect(screen.getByTestId('batch-preview')).toBeDisabled();
  });

  it('selects only eligible public IPs and writes the merged blacklist', async () => {
    renderSheet();
    await screen.findByTestId('batch-candidates');

    fireEvent.press(screen.getByTestId('batch-select-all'));
    expect(screen.getByTestId('batch-check-203.0.113.42').props.accessibilityState.checked).toBe(
      true,
    );
    expect(screen.getByTestId('batch-check-198.51.100.7').props.accessibilityState.checked).toBe(
      true,
    );
    expect(screen.getByTestId('batch-check-192.168.1.5').props.accessibilityState.checked).toBe(
      false,
    );

    fireEvent.press(screen.getByTestId('batch-preview'));
    expect(await screen.findByTestId('batch-summary')).toBeOnTheScreen();
    expect(screen.getByTestId('batch-summary-add')).toHaveTextContent(
      `${t('toolbox.fail2ban.batch.summaryAdd')}2`,
    );
    expect(screen.getByTestId('batch-summary-existing')).toHaveTextContent(
      `${t('toolbox.fail2ban.batch.summaryExisting')}1`,
    );

    fireEvent.press(screen.getByTestId('batch-confirm'));
    fireEvent.press(await screen.findByTestId('danger-confirm-check-ack'));
    fireEvent.press(screen.getByTestId('danger-confirm-confirm'));

    await waitFor(() =>
      expect(mockSet).toHaveBeenCalledWith(expect.anything(), 'banned', [
        '203.0.113.9',
        '203.0.113.42',
        '198.51.100.7',
      ]),
    );
    expect(await screen.findByTestId('batch-result')).toBeOnTheScreen();
    expect(
      screen.getByText(t('toolbox.fail2ban.batch.resultSuccess', { added: 2 })),
    ).toBeOnTheScreen();
  });

  it('does not write until the required danger checkbox is ticked', async () => {
    renderSheet();
    await screen.findByTestId('batch-candidates');

    fireEvent.press(screen.getByTestId('batch-select-all'));
    fireEvent.press(screen.getByTestId('batch-preview'));
    await screen.findByTestId('batch-summary');
    fireEvent.press(screen.getByTestId('batch-confirm'));

    const confirmButton = await screen.findByTestId('danger-confirm-confirm');
    expect(confirmButton).toBeDisabled();
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('applies username and IP exclusions to the preview', async () => {
    renderSheet();
    await screen.findByTestId('batch-candidates');

    fireEvent.press(screen.getByTestId('batch-exclude-user-root'));
    await waitFor(() => expect(screen.queryByTestId('batch-candidate-198.51.100.7')).toBeNull());

    fireEvent.press(screen.getByTestId('batch-exclude-ip-203.0.113.42'));
    await waitFor(() => expect(screen.queryByTestId('batch-candidate-203.0.113.42')).toBeNull());
  });

  it('warns when the read-back does not contain the submitted IPs', async () => {
    mockSet.mockResolvedValue(undefined);
    renderSheet();
    await screen.findByTestId('batch-candidates');

    await confirmSelection();

    expect(await screen.findByTestId('batch-result')).toBeOnTheScreen();
    expect(screen.getByText(t('toolbox.fail2ban.batch.resultStale'))).toBeOnTheScreen();
  });

  it('reports a failed write without claiming success', async () => {
    mockSet.mockRejectedValue(new Error('write failed'));
    renderSheet();
    await screen.findByTestId('batch-candidates');

    await confirmSelection();

    expect(await screen.findByTestId('batch-result-failed')).toBeOnTheScreen();
    expect(screen.getByText(t('toolbox.fail2ban.batch.resultFailed'))).toBeOnTheScreen();
  });

  it('blocks submission when the current blacklist cannot be read', async () => {
    mockList.mockImplementation((_session: unknown, kind: Fail2banListKind) =>
      kind === 'banned'
        ? Promise.reject(new Error('read failed'))
        : Promise.resolve([...currentIgnore]),
    );
    renderSheet();

    expect(await screen.findByTestId('batch-error')).toBeOnTheScreen();
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('explains when Fail2ban is not running', async () => {
    mockBase.mockResolvedValue(base({ isActive: false }));
    renderSheet();

    expect(await screen.findByTestId('batch-not-running')).toBeOnTheScreen();
    expect(screen.queryByTestId('batch-candidates')).toBeNull();
  });
});
