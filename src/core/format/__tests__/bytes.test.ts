import {
  compareByteSizes,
  formatCleanupSize,
  formatGigabytes,
  formatMegabytes,
} from '../bytes';

const GIB = 1024 ** 3;
const MIB = 1024 ** 2;

describe('formatCleanupSize', () => {
  it('uses GB at and above 1 GiB', () => {
    expect(formatCleanupSize(3.4 * GIB)).toBe('3.4 GB');
    expect(formatCleanupSize(GIB)).toBe('1.0 GB');
  });

  it('uses MB below 1 GiB', () => {
    expect(formatCleanupSize(120 * MIB)).toBe('120.0 MB');
    expect(formatCleanupSize(0)).toBe('0.0 MB');
  });

  it('clamps negative and non-finite values', () => {
    expect(formatCleanupSize(-1)).toBe('0.0 MB');
    expect(formatCleanupSize(Number.NaN)).toBe('0.0 MB');
  });
});

describe('explicit unit helpers', () => {
  it('formats GB and MB with one decimal', () => {
    expect(formatGigabytes(2.25 * GIB)).toBe('2.3 GB');
    expect(formatMegabytes(512 * MIB)).toBe('512.0 MB');
  });
});

describe('compareByteSizes', () => {
  it('reports a positive delta when more was freed', () => {
    expect(compareByteSizes(GIB, GIB + MIB)).toEqual({
      actual: '1.0 GB',
      difference: '+1.0 MB',
      differenceBytes: MIB,
      expected: '1.0 GB',
      relation: 'more',
    });
  });

  it('reports a negative delta when less was freed', () => {
    expect(compareByteSizes(2 * GIB, 1.5 * GIB)).toMatchObject({
      difference: '-512.0 MB',
      relation: 'less',
    });
  });

  it('reports equality', () => {
    expect(compareByteSizes(MIB, MIB)).toMatchObject({ difference: '0 B', relation: 'equal' });
  });
});
