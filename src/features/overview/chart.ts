import type { HistoryPoint } from './api/history';

export interface ChartGeometryOptions {
  width: number;
  height: number;
  /** Inner padding so strokes and labels are not clipped. */
  padding: number;
}

export interface ChartCoordinate {
  x: number;
  y: number;
}

export interface ChartGeometry {
  coords: ChartCoordinate[];
  linePath: string;
  areaPath: string;
  min: number;
  max: number;
}

/**
 * Evenly spaced x-axis (one slot per sample). A flat series is padded so the
 * line does not sit exactly on the frame edge.
 */
export function chartGeometry(
  points: readonly HistoryPoint[],
  options: ChartGeometryOptions,
): ChartGeometry {
  const { width, height, padding } = options;
  const plotWidth = Math.max(0, width - padding * 2);
  const plotHeight = Math.max(0, height - padding * 2);

  if (points.length === 0) {
    return { areaPath: '', coords: [], linePath: '', max: 0, min: 0 };
  }

  const rawMin = Math.min(...points.map((point) => point.value));
  const rawMax = Math.max(...points.map((point) => point.value));
  const span = rawMax - rawMin;
  const min = span === 0 ? rawMin - 1 : rawMin;
  const max = span === 0 ? rawMax + 1 : rawMax;
  const range = max - min;

  const coords = points.map((point, index) => ({
    x: padding + (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth),
    y: padding + (1 - (point.value - min) / range) * plotHeight,
  }));

  const linePath = coords
    .map((coord, index) => `${index === 0 ? 'M' : 'L'}${coord.x.toFixed(2)},${coord.y.toFixed(2)}`)
    .join(' ');
  const first = coords[0]!;
  const last = coords[coords.length - 1]!;
  const areaPath = `${linePath} L${last.x.toFixed(2)},${(height - padding).toFixed(2)} L${first.x.toFixed(2)},${(height - padding).toFixed(2)} Z`;

  return { areaPath, coords, linePath, max, min };
}

/** Nearest sample index for a touch x within the plot. */
export function indexAtX(x: number, width: number, count: number): number {
  if (count <= 1 || width <= 0) {
    return 0;
  }
  const ratio = Math.min(1, Math.max(0, x / width));
  return Math.round(ratio * (count - 1));
}
