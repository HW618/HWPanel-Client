import {
  DEFAULT_FRIENDLY_SCHEDULE,
  formatFriendlySchedule,
  parseFriendlySchedule,
} from '../schedule';

describe('friendly cron schedule', () => {
  it.each([
    ['15 * * * *', 'hourly'],
    ['30 2 * * *', 'daily'],
    ['0 7 * * 1', 'weekly'],
    ['45 18 12 * *', 'monthly'],
  ] as const)('parses %s as %s', (spec, kind) => {
    expect(parseFriendlySchedule(spec)?.kind).toBe(kind);
  });

  it('preserves the selected values when formatting back to cron', () => {
    const schedule = { ...DEFAULT_FRIENDLY_SCHEDULE, kind: 'weekly' as const, hour: 9, minute: 5 };
    expect(formatFriendlySchedule(schedule)).toBe('5 9 * * 1');
    expect(parseFriendlySchedule(formatFriendlySchedule(schedule))).toEqual(schedule);
  });

  it('leaves complex cron expressions in custom mode', () => {
    expect(parseFriendlySchedule('*/5 8-18 * * 1-5')).toBeNull();
    expect(parseFriendlySchedule('0 0 1 1,7 *')).toBeNull();
  });
});
