import {
  formatBytes,
  formatBytesPair,
  formatLoad,
  formatPercent,
  formatRate,
  uptimeParts,
} from '../index';

describe('formatPercent', () => {
  it('rounds to an integer with a percent sign', () => {
    expect(formatPercent(16.3448)).toBe('16%');
    expect(formatPercent(90)).toBe('90%');
    expect(formatPercent(69.9)).toBe('70%');
  });

  it('clamps out-of-range and non-finite values', () => {
    expect(formatPercent(-1)).toBe('0%');
    expect(formatPercent(140)).toBe('100%');
    expect(formatPercent(Number.NaN)).toBe('0%');
  });
});

describe('formatBytes', () => {
  it('keeps raw bytes below 1 KiB', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1023)).toBe('1023 B');
  });

  it('scales to KB, MB, GB, TB with one decimal', () => {
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(32 * 1024 ** 3)).toBe('32.0 GB');
    expect(formatBytes(1024 ** 4)).toBe('1.0 TB');
  });
});

describe('formatBytesPair', () => {
  it('expresses used and total in the total unit so the ring detail stays one line', () => {
    expect(formatBytesPair(704 * 1024 ** 2, 4 * 1024 ** 3)).toBe('0.7/4.0 GB');
    expect(formatBytesPair(6.7 * 1024 ** 3, 12.7 * 1024 ** 3)).toBe('6.7/12.7 GB');
  });

  it('drops the decimal for an empty used value', () => {
    expect(formatBytesPair(0, 4 * 1024 ** 3)).toBe('0/4.0 GB');
  });

  it('keeps raw bytes below 1 KiB', () => {
    expect(formatBytesPair(512, 1023)).toBe('512/1023 B');
  });

  it('clamps out-of-range and non-finite values', () => {
    expect(formatBytesPair(Number.NaN, -1)).toBe('0/0 B');
  });
});

describe('formatRate', () => {
  it('shows zero as 0 B/s without a decimal', () => {
    expect(formatRate(0)).toBe('0 B/s');
  });

  it('scales per second with one decimal', () => {
    expect(formatRate(512)).toBe('512 B/s');
    expect(formatRate(2048)).toBe('2.0 KB/s');
    expect(formatRate(5 * 1024 ** 2)).toBe('5.0 MB/s');
  });
});

describe('formatLoad', () => {
  it('joins the three load averages with two decimals', () => {
    expect(formatLoad(0.125, 0.5, 1)).toBe('0.13 / 0.50 / 1.00');
  });
});

describe('uptimeParts', () => {
  it('splits seconds into days, hours and minutes', () => {
    expect(uptimeParts(9232)).toEqual({ days: 0, hours: 2, minutes: 33 });
  });

  it('drops seconds and handles sub-minute values', () => {
    expect(uptimeParts(59)).toEqual({ days: 0, hours: 0, minutes: 0 });
    expect(uptimeParts(90_061)).toEqual({ days: 1, hours: 1, minutes: 1 });
  });
});
