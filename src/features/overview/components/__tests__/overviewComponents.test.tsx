// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { fireEvent } from '@testing-library/react-native';

import { i18n } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers';
import { renderWithTheme } from '@/core/ui/__tests__/helpers';

import { HostGreetingStrip } from '../HostGreetingStrip';
import { MetricSummaryCard } from '../MetricSummaryCard';
import { ProcessTopCard } from '../ProcessTopCard';
import { ResourceOverviewCard } from '../ResourceOverviewCard';
import { ServerSwitchPill } from '../ServerSwitchPill';
import { SwitchServerSheet } from '../SwitchServerSheet';

const t = i18n.t.bind(i18n);

describe('ServerSwitchPill', () => {
  it('renders the server name and emits presses', () => {
    const onPress = jest.fn();
    const { getByText, getByRole } = renderWithTheme(
      <ServerSwitchPill name="Prod" onPress={onPress} online testID="switch-pill" />,
    );

    expect(getByText('Prod')).toBeTruthy();
    fireEvent.press(getByRole('button'));
    expect(onPress).toHaveBeenCalled();
    expect(getByText('Prod')).toBeTruthy();
  });
});

describe('HostGreetingStrip', () => {
  it('renders hostname, distro, uptime and panel version', () => {
    const { getByText } = renderWithTheme(
      <HostGreetingStrip
        hostname="panel-host"
        os="Ubuntu 24.04.5 LTS"
        panelVersion="v2.5.1"
        uptimeSeconds={9232}
      />,
    );

    expect(getByText('panel-host')).toBeTruthy();
    expect(getByText(/Ubuntu 24\.04\.5 LTS/)).toBeTruthy();
    expect(
      getByText(new RegExp(t('overview.host.uptime', { duration: '2 小时 33 分' }))),
    ).toBeTruthy();
    expect(getByText(/1Panel v2\.5\.1/)).toBeTruthy();
  });

  it('omits the version when it is unknown', () => {
    const { queryByText } = renderWithTheme(
      <HostGreetingStrip hostname="panel-host" os="Ubuntu" uptimeSeconds={10} />,
    );

    expect(queryByText(/1Panel/)).toBeNull();
  });
});

describe('ResourceOverviewCard', () => {
  const props = {
    cpuPercent: 42,
    disk: { percent: 16.3448, total: 30_467_424_256, used: 4_979_855_360 },
    load: { l1: 0.12, l5: 0.08, l15: 0.05 },
    memory: { percent: 25, total: 4_294_967_296, used: 1_073_741_824 },
    swap: { percent: 0, total: 1_073_741_824, used: 0 },
  };

  it('renders the three gauges and their details', () => {
    const { getAllByText, getByTestId, getByText } = renderWithTheme(
      <ResourceOverviewCard {...props} testID="core" />,
    );

    expect(getByTestId('ring-cpu-value')).toHaveTextContent('58%');
    expect(getByTestId('ring-memory-value')).toHaveTextContent('3.0GB');
    expect(getByTestId('ring-disk-value')).toHaveTextContent('23.7GB');
    expect(getByText(t('overview.core.remainingHint'))).toBeTruthy();
    expect(getAllByText(t('overview.core.available'))).toHaveLength(3);
  });

  it('shows the load average and the swap strip', () => {
    const { getByText } = renderWithTheme(<ResourceOverviewCard {...props} />);

    expect(getByText('0.12 / 0.08 / 0.05')).toBeTruthy();
    expect(getByText('0 B / 1.0 GB')).toBeTruthy();
    expect(getByText(t('overview.core.load'))).toBeTruthy();
    expect(getByText(t('overview.core.swap'))).toBeTruthy();
  });
});

describe('MetricSummaryCard', () => {
  it('renders rows, badge and footer', () => {
    const onPress = jest.fn();
    const { getByText } = renderWithTheme(
      <MetricSummaryCard
        badge="eth0"
        footer="footer text"
        onPress={onPress}
        rows={[
          { label: 'up', value: '1.0 KB/s' },
          { label: 'down', value: '2.0 KB/s' },
        ]}
        title="Network"
      />,
    );

    expect(getByText('Network')).toBeTruthy();
    expect(getByText('eth0')).toBeTruthy();
    expect(getByText('1.0 KB/s')).toBeTruthy();
    expect(getByText('footer text')).toBeTruthy();
    fireEvent.press(getByText('Network'));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('ProcessTopCard', () => {
  const rows = [
    { cpuPercent: 12.5, memMB: 48.1, name: 'agent', pid: 2334, user: 'root' },
    { cpuPercent: 3, memMB: 10, name: 'nginx', pid: 900, user: 'www' },
  ];

  it('renders rows with name, pid and usage', () => {
    const { getByText } = renderWithTheme(
      <ProcessTopCard onChangeSort={() => undefined} rows={rows} sort="cpu" />,
    );

    expect(getByText('agent')).toBeTruthy();
    expect(getByText('nginx')).toBeTruthy();
    expect(getByText('12.5%')).toBeTruthy();
    expect(getByText('48.1 MB')).toBeTruthy();
    expect(getByText(t('overview.process.readOnly'))).toBeTruthy();
  });

  it('switches the sort order', () => {
    const onChangeSort = jest.fn();
    const { getByText } = renderWithTheme(
      <ProcessTopCard onChangeSort={onChangeSort} rows={rows} sort="cpu" />,
    );

    fireEvent.press(getByText(t('overview.process.sortMemory')));
    expect(onChangeSort).toHaveBeenCalledWith('memory');
  });

  it('shows an empty state', () => {
    const { getByText } = renderWithTheme(
      <ProcessTopCard onChangeSort={() => undefined} rows={[]} sort="cpu" />,
    );

    expect(getByText(t('overview.process.empty'))).toBeTruthy();
  });
});

describe('SwitchServerSheet', () => {
  const servers: ServerRecord[] = [
    {
      allowSelfSigned: false,
      authMode: 'api-key',
      createdAt: '2026-11-30T00:00:00.000Z',
      endpoint: 'https://a.example.com',
      id: 'srv-a',
      isDefault: true,
      name: 'Alpha',
    },
    {
      allowSelfSigned: false,
      authMode: 'password',
      createdAt: '2026-11-30T00:00:00.000Z',
      endpoint: 'https://b.example.com',
      id: 'srv-b',
      isDefault: false,
      name: 'Beta',
    },
  ];

  it('lists servers, marks the default and emits selections', () => {
    const onSelect = jest.fn();
    const { getByText } = renderWithTheme(
      <SwitchServerSheet
        currentId="srv-a"
        onAdd={() => undefined}
        onClose={() => undefined}
        onSelect={onSelect}
        onViewAll={() => undefined}
        servers={servers}
        visible
      />,
    );

    expect(getByText('Alpha')).toBeTruthy();
    expect(getByText('Beta')).toBeTruthy();
    expect(getByText(t('overview.switch.default'))).toBeTruthy();
    expect(getByText(t('overview.switch.current'))).toBeTruthy();

    fireEvent.press(getByText('Beta'));
    expect(onSelect).toHaveBeenCalledWith('srv-b');
  });

  it('exposes the list and add actions', () => {
    const onAdd = jest.fn();
    const onViewAll = jest.fn();
    const { getByText } = renderWithTheme(
      <SwitchServerSheet
        currentId="srv-a"
        onAdd={onAdd}
        onClose={() => undefined}
        onSelect={() => undefined}
        onViewAll={onViewAll}
        servers={servers}
        visible
      />,
    );

    fireEvent.press(getByText(t('overview.switch.viewAll')));
    fireEvent.press(getByText(t('overview.switch.add')));
    expect(onViewAll).toHaveBeenCalled();
    expect(onAdd).toHaveBeenCalled();
  });
});
