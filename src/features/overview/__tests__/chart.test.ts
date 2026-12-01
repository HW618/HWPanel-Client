import { chartGeometry, indexAtX } from '../chart';

describe('chartGeometry', () => {
  it('maps points into the padded plot area', () => {
    const geometry = chartGeometry(
      [
        { at: 0, value: 0 },
        { at: 1, value: 50 },
        { at: 2, value: 100 },
      ],
      { height: 100, padding: 0, width: 100 },
    );

    expect(geometry.coords).toEqual([
      { x: 0, y: 100 },
      { x: 50, y: 50 },
      { x: 100, y: 0 },
    ]);
    expect(geometry.linePath.startsWith('M0.00,100.00')).toBe(true);
    expect(geometry.areaPath.endsWith('Z')).toBe(true);
    expect(geometry.max).toBe(100);
    expect(geometry.min).toBe(0);
  });

  it('pads a flat series so the line stays visible', () => {
    const geometry = chartGeometry(
      [
        { at: 0, value: 10 },
        { at: 1, value: 10 },
      ],
      { height: 100, padding: 0, width: 100 },
    );

    expect(geometry.max).toBeGreaterThan(geometry.min);
    expect(geometry.coords[0]?.y).toBeGreaterThan(0);
  });

  it('returns an empty path for no points', () => {
    const geometry = chartGeometry([], { height: 100, padding: 0, width: 100 });
    expect(geometry.linePath).toBe('');
    expect(geometry.coords).toEqual([]);
  });

  it('respects the padding on both axes', () => {
    const geometry = chartGeometry(
      [
        { at: 0, value: 0 },
        { at: 1, value: 100 },
      ],
      { height: 100, padding: 10, width: 100 },
    );

    expect(geometry.coords[0]).toEqual({ x: 10, y: 90 });
    expect(geometry.coords[1]).toEqual({ x: 90, y: 10 });
  });
});

describe('indexAtX', () => {
  it('finds the nearest point index', () => {
    expect(indexAtX(0, 100, 3)).toBe(0);
    expect(indexAtX(40, 100, 3)).toBe(1);
    expect(indexAtX(99, 100, 3)).toBe(2);
  });

  it('clamps outside the plot', () => {
    expect(indexAtX(-20, 100, 3)).toBe(0);
    expect(indexAtX(200, 100, 3)).toBe(2);
    expect(indexAtX(10, 0, 3)).toBe(0);
  });
});
