import { parseHostSummary, parseProcessRows, parseResourceSnapshot, rootDisk } from '../parse';

const snapshotPayload = {
  uptime: 9232,
  procs: 16,
  load1: 0.12,
  load5: 0.08,
  load15: 0.05,
  cpuPercent: 4.2,
  cpuUsedPercent: 4.2,
  memoryTotal: 4_294_967_296,
  memoryUsed: 1_073_741_824,
  memoryAvailable: 3_221_225_472,
  memoryCache: 536_870_912,
  memoryShard: 0,
  memoryUsedPercent: 25,
  cpuDetailedPercent: [4.5, 3.5],
  swapMemoryTotal: 1_073_741_824,
  swapMemoryUsed: 0,
  swapMemoryUsedPercent: 0,
  ioReadBytes: 1024,
  ioWriteBytes: 2048,
  netBytesSent: 23_517_294,
  netBytesRecv: 16_309_035,
  diskData: [
    {
      path: '/',
      type: 'btrfs',
      device: '/dev/vdb1',
      total: 30_467_424_256,
      free: 25_487_568_896,
      used: 4_979_855_360,
      usedPercent: 16.344851859340583,
    },
    {
      path: '/boot',
      type: 'ext4',
      device: '/dev/vdb2',
      total: 1_048_576_000,
      free: 900_000_000,
      used: 148_576_000,
      usedPercent: 14.17,
    },
  ],
};

describe('parseResourceSnapshot', () => {
  it('maps the v2.5.1 current payload', () => {
    const snapshot = parseResourceSnapshot(snapshotPayload);

    expect(snapshot).not.toBeNull();
    expect(snapshot?.cpuPercent).toBe(4.2);
    expect(snapshot?.load).toEqual({ l1: 0.12, l5: 0.08, l15: 0.05 });
    expect(snapshot?.memory).toEqual({
      total: 4_294_967_296,
      used: 1_073_741_824,
      available: 3_221_225_472,
      cache: 536_870_912,
      shard: 0,
      percent: 25,
    });
    expect(snapshot?.cpuDetailedPercent).toEqual([4.5, 3.5]);
    expect(snapshot?.swap).toEqual({ total: 1_073_741_824, used: 0, percent: 0 });
    expect(snapshot?.io).toEqual({ readBytes: 1024, writeBytes: 2048 });
    expect(snapshot?.net).toEqual({ sent: 23_517_294, recv: 16_309_035 });
    expect(snapshot?.uptimeSeconds).toBe(9232);
    expect(snapshot?.disks).toHaveLength(2);
    expect(snapshot?.disks[0]).toEqual({
      path: '/',
      device: '/dev/vdb1',
      total: 30_467_424_256,
      used: 4_979_855_360,
      percent: 16.344851859340583,
    });
  });

  it('rejects a non-object payload', () => {
    expect(parseResourceSnapshot(null)).toBeNull();
    expect(parseResourceSnapshot('nope')).toBeNull();
  });

  it('defaults missing numeric fields to zero instead of NaN', () => {
    const snapshot = parseResourceSnapshot({ cpuPercent: '9' });

    expect(snapshot?.cpuPercent).toBe(0);
    expect(snapshot?.memory).toEqual({
      total: 0,
      used: 0,
      available: 0,
      cache: 0,
      shard: 0,
      percent: 0,
    });
    expect(snapshot?.cpuDetailedPercent).toEqual([]);
    expect(snapshot?.disks).toEqual([]);
  });

  it('skips disk rows without a usable total', () => {
    const snapshot = parseResourceSnapshot({
      diskData: [
        { path: '/', total: 0 },
        { path: '/data', total: 100, used: 10, usedPercent: 10 },
      ],
    });

    expect(snapshot?.disks).toHaveLength(1);
    expect(snapshot?.disks[0]?.path).toBe('/data');
  });
});

describe('rootDisk', () => {
  it('prefers the mount at /', () => {
    const snapshot = parseResourceSnapshot(snapshotPayload);
    expect(rootDisk(snapshot?.disks ?? [])?.path).toBe('/');
  });

  it('falls back to the first mount when / is absent', () => {
    expect(rootDisk([{ path: '/data', total: 1, used: 1, percent: 100 }])?.path).toBe('/data');
    expect(rootDisk([])).toBeUndefined();
  });
});

describe('parseHostSummary', () => {
  it('maps the v2.5.1 base payload', () => {
    const summary = parseHostSummary({
      hostname: 'panel-host',
      os: 'linux',
      prettyDistro: 'Ubuntu 24.04.5 LTS',
      platformVersion: '24.04',
      kernelArch: 'aarch64',
      cpuCores: 2,
      cpuLogicalCores: 4,
      cpuModelName: 'Neoverse-N1',
      ipV4Addr: '192.168.139.228',
    });

    expect(summary).toEqual({
      hostname: 'panel-host',
      os: 'Ubuntu 24.04.5 LTS',
      ipAddress: '192.168.139.228',
      cpuCores: 2,
      cpuLogicalCores: 4,
      cpuModelName: 'Neoverse-N1',
    });
  });

  it('returns null without a hostname', () => {
    expect(parseHostSummary({ os: 'linux' })).toBeNull();
    expect(parseHostSummary(null)).toBeNull();
  });

  it('falls back to os/platformVersion when prettyDistro is missing', () => {
    const summary = parseHostSummary({
      hostname: 'h',
      os: 'linux',
      platform: 'ubuntu',
      platformVersion: '24.04',
      cpuCores: 1,
    });

    expect(summary?.os).toBe('ubuntu 24.04');
    expect(summary?.cpuLogicalCores).toBe(1);
  });
});

describe('parseProcessRows', () => {
  it('maps the top process payload', () => {
    const rows = parseProcessRows([
      {
        name: '1panel-agent',
        pid: 2334,
        percent: 0.09687632577928686,
        memory: 50_413_568,
        cmd: '/usr/bin/1panel-agent',
        user: 'root',
      },
    ]);

    expect(rows).toEqual([
      {
        pid: 2334,
        name: '1panel-agent',
        user: 'root',
        cpuPercent: 0.09687632577928686,
        memMB: 48.1,
      },
    ]);
  });

  it('drops malformed entries and tolerates a missing array', () => {
    expect(parseProcessRows(null)).toEqual([]);
    expect(parseProcessRows([{ name: 'x' }, { pid: 7, name: 'ok' }])).toEqual([
      { pid: 7, name: 'ok', user: undefined, cpuPercent: 0, memMB: 0 },
    ]);
  });
});
