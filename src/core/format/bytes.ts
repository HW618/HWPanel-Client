/**
 * Clean-up size display and expected/actual comparison (roadmap R0/M4).
 * Formatting only; no i18n copy and no business rules.
 */

import { formatBytes } from './index';

const KIB = 1024;
const MIB = KIB ** 2;
const GIB = KIB ** 3;

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/**
 * Scan/clean amounts are shown in GB above 1 GiB and in MB below it, matching
 * the prototype's "预计释放 3.4 GB" / "跳过 120 MB" copy.
 */
export function formatCleanupSize(bytes: number): string {
  const value = Math.max(0, finiteOrZero(bytes));
  if (value >= GIB) {
    return `${(value / GIB).toFixed(1)} GB`;
  }
  return `${(value / MIB).toFixed(1)} MB`;
}

/** One-decimal display in an explicit unit. */
export function formatGigabytes(bytes: number): string {
  return `${(Math.max(0, finiteOrZero(bytes)) / GIB).toFixed(1)} GB`;
}

export function formatMegabytes(bytes: number): string {
  return `${(Math.max(0, finiteOrZero(bytes)) / MIB).toFixed(1)} MB`;
}

export type SizeRelation = 'more' | 'less' | 'equal';

export interface ByteSizeComparison {
  expected: string;
  actual: string;
  /** Signed delta: `+1.2 GB` / `-240.0 MB` / `0 B`. */
  difference: string;
  differenceBytes: number;
  relation: SizeRelation;
}

/**
 * Compare the size promised before cleaning with what the panel actually
 * freed. Negative deltas stay explicit so the UI never hides a shortfall.
 */
export function compareByteSizes(expectedBytes: number, actualBytes: number): ByteSizeComparison {
  const expected = Math.max(0, finiteOrZero(expectedBytes));
  const actual = Math.max(0, finiteOrZero(actualBytes));
  const differenceBytes = actual - expected;
  const magnitude = formatBytes(Math.abs(differenceBytes));
  const difference =
    differenceBytes > 0 ? `+${magnitude}` : differenceBytes < 0 ? `-${magnitude}` : '0 B';

  return {
    actual: formatBytes(actual),
    difference,
    differenceBytes,
    expected: formatBytes(expected),
    relation: differenceBytes > 0 ? 'more' : differenceBytes < 0 ? 'less' : 'equal',
  };
}
