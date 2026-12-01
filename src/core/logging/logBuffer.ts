/**
 * Bounded log buffer shared by container, compose and app task log views
 * (contracts/api/container.md §3.6: render at most 1000 lines).
 */

export const MAX_LOG_LINES = 1000;

export function appendLogLines(
  existing: readonly string[],
  incoming: readonly string[],
  max = MAX_LOG_LINES,
): string[] {
  const next = [...existing];
  for (const chunk of incoming) {
    for (const line of chunk.split('\n')) {
      next.push(line);
    }
  }
  return next.length > max ? next.slice(next.length - max) : next;
}

export function lastLines(lines: readonly string[], count: number): string[] {
  if (count <= 0) {
    return [];
  }
  return lines.slice(Math.max(0, lines.length - count));
}

/** Number of lines containing the needle (case-insensitive). */
export function countMatches(lines: readonly string[], query: string): number {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) {
    return 0;
  }
  return lines.reduce((total, line) => total + (line.toLowerCase().includes(needle) ? 1 : 0), 0);
}
