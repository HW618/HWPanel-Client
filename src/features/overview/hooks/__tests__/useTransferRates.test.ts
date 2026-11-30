import { renderHook } from '@testing-library/react-native';

import type { ResourceSnapshot } from '../../api/types';
import { useTransferRates } from '../useTransferRates';

function snapshot(sent: number): ResourceSnapshot {
  return {
    cpuDetailedPercent: [],
    cpuPercent: 0,
    disks: [],
    io: { readBytes: 0, writeBytes: 0 },
    load: { l1: 0, l5: 0, l15: 0 },
    memory: { available: 0, cache: 0, percent: 0, shard: 0, total: 0, used: 0 },
    net: { recv: sent, sent },
    swap: { percent: 0, total: 0, used: 0 },
    uptimeSeconds: 0,
  };
}

describe('useTransferRates', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('restarts the baseline when the interface reset key changes', () => {
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(1_000);

    const { result, rerender } = renderHook(
      ({ sample, resetKey }: { sample: ResourceSnapshot; resetKey: string }) =>
        useTransferRates('srv-1', sample, resetKey),
      { initialProps: { resetKey: 'all', sample: snapshot(0) } },
    );

    now.mockReturnValue(2_000);
    rerender({ resetKey: 'all', sample: snapshot(1_000) });
    expect(result.current.up).toBe(1_000);

    // A new interface has unrelated counters: the first sample must not spike.
    now.mockReturnValue(2_500);
    rerender({ resetKey: 'eth0', sample: snapshot(5_000) });
    expect(result.current.up).toBe(0);

    now.mockReturnValue(3_500);
    rerender({ resetKey: 'eth0', sample: snapshot(6_000) });
    expect(result.current.up).toBe(1_000);
  });
});
