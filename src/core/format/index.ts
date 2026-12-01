/**
 * Human-readable number formatting shared by every screen
 * (contracts/domain/thresholds.md §4, contracts/api/monitor.md §3.6).
 * Units stay ASCII; Chinese copy lives in `src/core/i18n`.
 */

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const;

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/** Integer percent for display; judgement uses the raw value elsewhere. */
export function formatPercent(percent: number): string {
  const clamped = Math.min(100, Math.max(0, finiteOrZero(percent)));
  return `${Math.round(clamped)}%`;
}

/** Capacity with one decimal above 1 KiB; raw bytes stay integral. */
export function formatBytes(bytes: number): string {
  const value = Math.max(0, finiteOrZero(bytes));
  if (value < 1024) {
    return `${Math.round(value)} B`;
  }
  return scale(value, '');
}

export interface ByteParts {
  value: string;
  unit: string;
}

/** Same scaling as `formatBytes`, split for compact two-size ring typography. */
export function formatBytesParts(bytes: number): ByteParts {
  let value = Math.max(0, finiteOrZero(bytes));
  if (value < 1024) {
    return { unit: 'B', value: String(Math.round(value)) };
  }
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return { unit: UNITS[unitIndex]!, value: value.toFixed(1) };
}

/** Transfer rate; zero is shown as `0 B/s` without a decimal. */
export function formatRate(bytesPerSecond: number): string {
  const value = Math.max(0, finiteOrZero(bytesPerSecond));
  if (value < 1024) {
    return `${Math.round(value)} B/s`;
  }
  return scale(value, '/s');
}

/**
 * Used/total capacity in the total's unit (`705.4 MB / 3.9 GB` becomes
 * `0.7/3.9 GB`), so compact ring detail stays on one line.
 */
export function formatBytesPair(used: number, total: number): string {
  const totalValue = Math.max(0, finiteOrZero(total));
  if (totalValue < 1024) {
    return `${Math.round(Math.max(0, finiteOrZero(used)))}/${Math.round(totalValue)} B`;
  }
  let unitIndex = 0;
  let scaledTotal = totalValue;
  while (scaledTotal >= 1024 && unitIndex < UNITS.length - 1) {
    scaledTotal /= 1024;
    unitIndex += 1;
  }
  const scaledUsed = Math.max(0, finiteOrZero(used)) / 1024 ** unitIndex;
  const usedText = scaledUsed === 0 ? '0' : scaledUsed.toFixed(1);
  return `${usedText}/${scaledTotal.toFixed(1)} ${UNITS[unitIndex]}`;
}

/** Load averages are dimensionless and keep two decimals. */
export function formatLoad(l1: number, l5: number, l15: number): string {
  return [l1, l5, l15].map((value) => finiteOrZero(value).toFixed(2)).join(' / ');
}

export interface UptimeParts {
  days: number;
  hours: number;
  minutes: number;
}

/** Splits an uptime in seconds; the UI picks the localized template. */
export function uptimeParts(seconds: number): UptimeParts {
  const totalMinutes = Math.floor(Math.max(0, finiteOrZero(seconds)) / 60);
  return {
    days: Math.floor(totalMinutes / (24 * 60)),
    hours: Math.floor((totalMinutes % (24 * 60)) / 60),
    minutes: totalMinutes % 60,
  };
}

function scale(value: number, suffix: string): string {
  let unitIndex = 0;
  let scaled = value;
  while (scaled >= 1024 && unitIndex < UNITS.length - 1) {
    scaled /= 1024;
    unitIndex += 1;
  }
  return `${scaled.toFixed(1)} ${UNITS[unitIndex]}${suffix}`;
}
