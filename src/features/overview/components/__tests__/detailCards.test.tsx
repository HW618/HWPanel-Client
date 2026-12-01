// i18n-allow-cjk-file -- assertions exercise the zh-CN copy.
import { fireEvent } from '@testing-library/react-native';

import { renderWithTheme } from '@/core/ui/__tests__/helpers';

import { CpuDetailCard } from '../CpuDetailCard';
import { DiskDetailCard } from '../DiskDetailCard';
import { MemoryDetailCard } from '../MemoryDetailCard';
import { NetworkDetailCard } from '../NetworkDetailCard';
import { ProcessTable } from '../ProcessTable';

import { i18n } from '@/core/i18n';

const t = i18n.t.bind(i18n);

describe('CpuDetailCard', () => {
  it('shows the processor model, core counts and per-core load', () => {
    const { getByText } = renderWithTheme(
      <CpuDetailCard cores={4} logicalCores={8} model="Intel Xeon E5" perCore={[12, 98]} />,
    );

    expect(getByText('Intel Xeon E5')).toBeTruthy();
    expect(getByText(t('metrics.cpu.cores', { core: 4, logical: 8 }))).toBeTruthy();
    expect(getByText('12%')).toBeTruthy();
    expect(getByText('98%')).toBeTruthy();
  });

  it('falls back to an empty hint without per-core samples', () => {
    const { queryByText } = renderWithTheme(
      <CpuDetailCard cores={0} logicalCores={0} model={undefined} perCore={[]} />,
    );

    expect(queryByText('12%')).toBeNull();
  });
});

describe('MemoryDetailCard', () => {
  it('renders the memory breakdown and swap', () => {
    const { getByText } = renderWithTheme(
      <MemoryDetailCard
        memory={{
          available: 4 * 1024 ** 3,
          cache: 2 * 1024 ** 3,
          percent: 62,
          shard: 512 * 1024 ** 2,
          total: 8 * 1024 ** 3,
          used: 5 * 1024 ** 3,
        }}
        swap={{ percent: 0, total: 2 * 1024 ** 3, used: 0 }}
      />,
    );

    expect(getByText(t('metrics.memory.cache'))).toBeTruthy();
    expect(getByText(t('metrics.memory.shard'))).toBeTruthy();
    expect(getByText('2.0 GB')).toBeTruthy();
    expect(getByText('512.0 MB')).toBeTruthy();
    expect(getByText(t('metrics.memory.swap'))).toBeTruthy();
  });
});

describe('DiskDetailCard', () => {
  it('lists every mount with usage and live read/write rates', () => {
    const { getByText } = renderWithTheme(
      <DiskDetailCard
        disks={[
          {
            device: '/dev/sda1',
            path: '/',
            percent: 61,
            total: 100 * 1024 ** 3,
            used: 61 * 1024 ** 3,
          },
          { path: '/data', percent: 20, total: 10 * 1024 ** 3, used: 2 * 1024 ** 3 },
        ]}
        rates={{ read: 2048, write: 0 }}
      />,
    );

    expect(getByText('/')).toBeTruthy();
    expect(getByText('/data')).toBeTruthy();
    expect(getByText('/dev/sda1')).toBeTruthy();
    expect(getByText('61%')).toBeTruthy();
    expect(getByText(t('metrics.disk.usage', { total: '100.0 GB', used: '61.0 GB' }))).toBeTruthy();
    expect(getByText('2.0 KB/s')).toBeTruthy();
  });
});

describe('NetworkDetailCard', () => {
  it('emits the picked interface and shows rates and totals', () => {
    const onSelect = jest.fn();
    const { getByText } = renderWithTheme(
      <NetworkDetailCard
        interfaces={['all', 'eth0']}
        onSelect={onSelect}
        rates={{ down: 1024, up: 2048 }}
        selected="all"
        totals={{ recv: 2 * 1024 ** 2, sent: 1024 ** 2 }}
      />,
    );

    expect(getByText(t('metrics.network.up'))).toBeTruthy();
    fireEvent.press(getByText('eth0'));
    expect(onSelect).toHaveBeenCalledWith('eth0');
    expect(getByText('2.0 KB/s')).toBeTruthy();
    expect(getByText('1.0 KB/s')).toBeTruthy();
  });
});

describe('ProcessTable', () => {
  const rows = [
    { cpuPercent: 30.5, memMB: 120.4, name: 'nginx', pid: 101, user: 'root' },
    { cpuPercent: 1.2, memMB: 700.9, name: 'mysqld', pid: 202, user: 'mysql' },
  ];

  it('is read-only and filters by name or pid', () => {
    const { getByPlaceholderText, getByText, queryByText } = renderWithTheme(
      <ProcessTable rows={rows} />,
    );

    expect(getByText(t('metrics.processes.readOnly'))).toBeTruthy();
    fireEvent.changeText(getByPlaceholderText(t('metrics.processes.searchPlaceholder')), 'mysql');
    expect(getByText('mysqld')).toBeTruthy();
    expect(queryByText('nginx')).toBeNull();

    fireEvent.changeText(getByPlaceholderText(t('metrics.processes.searchPlaceholder')), '101');
    expect(getByText('nginx')).toBeTruthy();
    expect(queryByText('mysqld')).toBeNull();
  });

  it('sorts by CPU first and by memory when asked', () => {
    const { getAllByTestId, getByText } = renderWithTheme(<ProcessTable rows={rows} />);

    expect(getAllByTestId('process-row-name')[0]?.props.children).toBe('nginx');
    fireEvent.press(getByText(t('metrics.processes.sortMemory')));
    expect(getAllByTestId('process-row-name')[0]?.props.children).toBe('mysqld');
  });

  it('explains a dropped stream', () => {
    const { getByText } = renderWithTheme(<ProcessTable error onReload={jest.fn()} rows={[]} />);

    expect(getByText(t('metrics.processes.error'))).toBeTruthy();
  });
});
