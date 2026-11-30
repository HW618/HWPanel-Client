import { fireEvent, screen } from '@testing-library/react-native';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers/types';
import { MODES, renderWithTheme } from '@/core/ui/__tests__/helpers';

import { ServerCard } from '../ServerCard';

const t = i18n.t.bind(i18n);

function record(overrides: Partial<ServerRecord> = {}): ServerRecord {
  return {
    allowSelfSigned: false,
    authMode: 'api-key',
    createdAt: '2026-11-30T00:00:00.000Z',
    endpoint: 'https://panel.example.com',
    id: 'srv-1',
    isDefault: false,
    name: 'Prod',
    ...overrides,
  };
}

describe.each(MODES)('%s mode', (mode) => {
  it('renders an online server', () => {
    renderWithTheme(
      <ServerCard
        onMenu={() => {}}
        onPress={() => {}}
        server={record({ panelVersion: 'v2.5.1' })}
        status="online"
      />,
      mode,
    );

    expect(screen.getByText('Prod')).toBeOnTheScreen();
    expect(screen.getByText('https://panel.example.com')).toBeOnTheScreen();
    expect(screen.getByText(t('servers.status.online'))).toBeOnTheScreen();
    expect(screen.getByText('v2.5.1')).toBeOnTheScreen();
  });
});

describe('ServerCard', () => {
  it('marks the default server', () => {
    renderWithTheme(
      <ServerCard
        onMenu={() => {}}
        onPress={() => {}}
        server={record({ isDefault: true })}
        status="online"
      />,
    );

    expect(screen.getByText(t('servers.card.default'))).toBeOnTheScreen();
  });

  it('shows the offline footer with last seen and error', () => {
    renderWithTheme(
      <ServerCard
        onMenu={() => {}}
        onPress={() => {}}
        server={record({
          lastError: {
            at: '2026-11-30T09:00:00.000Z',
            kind: 'network',
            message: t('servers.toast.offline'),
          },
          lastSeenAt: '2026-11-30T08:00:00.000Z',
        })}
        status="offline"
      />,
    );

    expect(screen.getByText(t('servers.status.offline'))).toBeOnTheScreen();
    expect(screen.getByText(t('servers.toast.offline'))).toBeOnTheScreen();
    expect(screen.getByText(new RegExp('2026-11-30'))).toBeOnTheScreen();
  });

  it('opens the card and the menu', () => {
    const onPress = jest.fn();
    const onMenu = jest.fn();
    renderWithTheme(
      <ServerCard onMenu={onMenu} onPress={onPress} server={record()} status="online" />,
    );

    fireEvent.press(screen.getByText('Prod'));
    fireEvent.press(screen.getByLabelText(t('servers.card.menu')));

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onMenu).toHaveBeenCalledTimes(1);
  });

  it('renders CPU and memory metrics when provided', () => {
    renderWithTheme(
      <ServerCard
        cpuPercent={42}
        memPercent={73}
        onMenu={() => {}}
        onPress={() => {}}
        server={record()}
        status="online"
      />,
    );

    expect(screen.getByText('42%')).toBeOnTheScreen();
    expect(screen.getByText('73%')).toBeOnTheScreen();
  });

  it('omits metrics when data is unavailable', () => {
    renderWithTheme(
      <ServerCard onMenu={() => {}} onPress={() => {}} server={record()} status="online" />,
    );

    expect(screen.queryByText('42%')).toBeNull();
    expect(screen.queryByText(t('servers.card.cpu'))).toBeNull();
  });
});
