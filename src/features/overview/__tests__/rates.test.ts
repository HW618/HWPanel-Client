import { ratesFrom, type RateSample } from '../rates';

function sample(overrides: Partial<RateSample> = {}): RateSample {
  return { at: 1_000_000, read: 0, recv: 0, sent: 0, write: 0, ...overrides };
}

describe('ratesFrom', () => {
  it('returns zero rates without a previous sample', () => {
    expect(ratesFrom(null, sample({ sent: 500 }))).toEqual({ down: 0, read: 0, up: 0, write: 0 });
  });

  it('divides byte deltas by the elapsed seconds', () => {
    const previous = sample({ at: 1_000_000, read: 2000, recv: 4000, sent: 1000, write: 6000 });
    const current = sample({ at: 1_005_000, read: 3000, recv: 9000, sent: 3000, write: 8000 });

    expect(ratesFrom(previous, current)).toEqual({
      down: 1000,
      read: 200,
      up: 400,
      write: 400,
    });
  });

  it('clamps counters that reset instead of going negative', () => {
    const previous = sample({ at: 1_000_000, sent: 9000 });
    const current = sample({ at: 1_001_000, sent: 100 });

    expect(ratesFrom(previous, current).up).toBe(0);
  });

  it('protects against a zero or backwards clock', () => {
    const previous = sample({ at: 1_000_000, sent: 0 });
    const current = sample({ at: 1_000_000, sent: 1000 });

    expect(ratesFrom(previous, current).up).toBe(0);
  });
});
