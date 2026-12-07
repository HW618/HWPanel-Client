/**
 * Display helpers for `/cronjobs/next` results (roadmap R0/M3).
 *
 * The panel computes the schedule; the client must never re-implement cron.
 * These helpers only format the returned timestamps and drop past/invalid
 * entries before showing "next runs".
 */

const TIME_PREFIX_RE = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/;

/** `2026-12-02T03:00:00+08:00` → `2026-12-02 03:00`; invalid → ''. */
export function formatRunTime(value: string): string {
  const match = TIME_PREFIX_RE.exec(value.trim());
  return match ? `${match[1]} ${match[2]}` : '';
}

function timeOf(value: string): number | null {
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

/**
 * Keep the original panel strings (timezone included), sorted ascending,
 * de-duplicated, and limited to `limit` upcoming entries.
 */
export function upcomingRunTimes(
  times: readonly string[],
  now = Date.now(),
  limit = 5,
): string[] {
  if (limit <= 0) {
    return [];
  }
  const seen = new Set<string>();
  const upcoming: string[] = [];
  for (const value of times) {
    const time = timeOf(value);
    if (time == null || time <= now || seen.has(value)) {
      continue;
    }
    seen.add(value);
    upcoming.push(value);
  }
  return upcoming
    .sort((a, b) => (timeOf(a) ?? 0) - (timeOf(b) ?? 0))
    .slice(0, Math.floor(limit));
}

/** Formatted next-run labels for the schedule preview. */
export function formatNextRuns(
  times: readonly string[],
  now = Date.now(),
  limit = 5,
): string[] {
  return upcomingRunTimes(times, now, limit)
    .map(formatRunTime)
    .filter((label) => label.length > 0);
}
