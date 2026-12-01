import { formatNextRuns, formatRunTime, upcomingRunTimes } from '../next-runs';

const NOW = Date.parse('2026-12-01T12:00:00Z');

describe('formatRunTime', () => {
  it('keeps the panel date and time without converting zones', () => {
    expect(formatRunTime('2026-12-02T03:00:00+08:00')).toBe('2026-12-02 03:00');
    expect(formatRunTime('2026-12-02 03:00:00')).toBe('2026-12-02 03:00');
  });

  it('returns an empty string for unparseable values', () => {
    expect(formatRunTime('')).toBe('');
    expect(formatRunTime('not a time')).toBe('');
  });
});

describe('upcomingRunTimes', () => {
  it('drops past times, sorts ascending and de-duplicates', () => {
    expect(
      upcomingRunTimes(
        [
          '2026-12-01T13:00:00Z',
          '2026-12-01T11:00:00Z',
          '2026-12-01T14:00:00Z',
          '2026-12-01T13:00:00Z',
        ],
        NOW,
      ),
    ).toEqual(['2026-12-01T13:00:00Z', '2026-12-01T14:00:00Z']);
  });

  it('limits the preview to five entries', () => {
    const times = Array.from(
      { length: 8 },
      (_, index) => `2026-12-02T0${index}:00:00Z`,
    );
    expect(upcomingRunTimes(times, NOW)).toHaveLength(5);
    expect(upcomingRunTimes(times, NOW, 2)).toHaveLength(2);
  });

  it('ignores invalid entries', () => {
    expect(upcomingRunTimes(['bad'], NOW)).toEqual([]);
  });
});

describe('formatNextRuns', () => {
  it('returns formatted labels for the upcoming window', () => {
    expect(formatNextRuns(['2026-12-01T13:00:00Z'], NOW)).toEqual(['2026-12-01 13:00']);
  });
});
