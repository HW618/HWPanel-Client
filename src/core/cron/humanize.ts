/**
 * Cron expression → human schedule (contracts/api/cron.md §3).
 *
 * Only the shapes 1Panel's scheduler actually produces are described; anything
 * else falls back to the raw expression instead of showing "unknown".
 */

export type CronTranslate = (key: string, params?: Record<string, string | number>) => string;

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

function clock(hour: number, minute: number): string {
  return `${pad(hour)}:${pad(minute)}`;
}

function intervalOf(field: string): number | null {
  const match = /^\*\/(\d+)$/.exec(field);
  if (!match) {
    return null;
  }
  const value = Number(match[1]);
  return value > 0 ? value : null;
}

function intOf(field: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(field)) {
    return null;
  }
  const value = Number(field);
  return value >= min && value <= max ? value : null;
}

/** `@every 10m` / `@every 30s`. */
function everyOf(expr: string): { count: number; unit: 'm' | 's' } | null {
  const match = /^@every (\d+)([ms])$/.exec(expr);
  if (!match) {
    return null;
  }
  const count = Number(match[1]);
  return count > 0 ? { count, unit: match[2] as 'm' | 's' } : null;
}

export function humanizeCron(expr: string, t: CronTranslate): string {
  const each = everyOf(expr);
  if (each != null) {
    return each.unit === 'm'
      ? t('cron.human.everyMinutes', { count: each.count })
      : t('cron.human.everySeconds', { count: each.count });
  }

  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) {
    return expr;
  }
  const [minuteField, hourField, dayField, monthField, weekdayField] = parts as [
    string,
    string,
    string,
    string,
    string,
  ];

  if (monthField !== '*' || weekdayField.includes(',')) {
    return expr;
  }

  if (minuteField === '*') {
    return t('cron.human.everyMinute');
  }

  const minuteInterval = intervalOf(minuteField);
  if (minuteInterval != null) {
    return t('cron.human.everyMinutes', { count: minuteInterval });
  }

  const minute = intOf(minuteField, 0, 59);
  if (minute == null) {
    return expr;
  }

  if (hourField === '*') {
    return minute === 0 ? t('cron.human.hourlyOnTheHour') : t('cron.human.hourlyAt', { minute });
  }

  const hourInterval = intervalOf(hourField);
  if (hourInterval != null) {
    return t('cron.human.everyHours', { count: hourInterval, minute });
  }

  const hour = intOf(hourField, 0, 23);
  if (hour == null) {
    return expr;
  }

  const dayInterval = intervalOf(dayField);
  if (dayInterval != null && weekdayField === '*') {
    return t('cron.human.everyDays', { count: dayInterval, time: clock(hour, minute) });
  }

  if (/^\d+$/.test(dayField)) {
    const day = intOf(dayField, 1, 31);
    if (day == null || weekdayField !== '*') {
      return expr;
    }
    return t('cron.human.monthlyAt', { day, time: clock(hour, minute) });
  }

  if (dayField === '*' && weekdayField === '*') {
    return t('cron.human.dailyAt', { time: clock(hour, minute) });
  }

  if (dayField === '*' && /^\d+$/.test(weekdayField)) {
    const weekday = intOf(weekdayField, 0, 6);
    if (weekday == null) {
      return expr;
    }
    return t('cron.human.weeklyAt', {
      time: clock(hour, minute),
      weekday: t(`cron.weekdays.${weekday}`),
    });
  }

  return expr;
}
