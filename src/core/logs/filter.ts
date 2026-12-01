/**
 * Log view helpers shared by the log centre and site logs (roadmap R0/M2).
 *
 * These are pure: they never know where the lines came from and never fetch.
 * The keyword / status filters always apply to the already-loaded range, which
 * the UI must state ("only filters the loaded range").
 */

export type StatusClass = '2xx' | '3xx' | '4xx' | '5xx';

export interface LogFilterOptions {
  keyword?: string;
  /** Omit or pass `null` for "all classes". */
  statusClass?: StatusClass | null;
  caseSensitive?: boolean;
}

/** Split a log payload into lines, dropping only the trailing newline. */
export function splitLogLines(text: string): string[] {
  if (text.length === 0) {
    return [];
  }
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

/** Last `count` lines, preserving order. */
export function tailLines(lines: readonly string[], count: number): string[] {
  if (!Number.isFinite(count) || count <= 0 || lines.length === 0) {
    return [];
  }
  const size = Math.floor(count);
  return size >= lines.length ? [...lines] : lines.slice(lines.length - size);
}

/** HTTP status class, or null when the code is outside 100–599. */
export function statusClassOf(code: number): StatusClass | null {
  if (!Number.isFinite(code) || code < 100 || code > 599) {
    return null;
  }
  const bucket = Math.floor(code / 100);
  switch (bucket) {
    case 2:
      return '2xx';
    case 3:
      return '3xx';
    case 4:
      return '4xx';
    case 5:
      return '5xx';
    default:
      return null;
  }
}

const STATUS_TOKEN_RE = /\b([1-5]\d{2})\b/;

/**
 * First HTTP status token on an access-log line. Access logs are the only
 * source that uses the status filter; error logs call the filter without it.
 */
export function statusCodeOf(line: string): number | null {
  const match = STATUS_TOKEN_RE.exec(line);
  if (!match) {
    return null;
  }
  const code = Number(match[1]);
  return statusClassOf(code) == null ? null : code;
}

/**
 * Apply keyword and (access-log only) status-class filters to loaded lines.
 * Empty results are a valid "no match in loaded range", not an error.
 */
export function filterLogLines(
  lines: readonly string[],
  options: LogFilterOptions = {},
): string[] {
  const keyword = options.keyword?.trim() ?? '';
  const needle = options.caseSensitive ? keyword : keyword.toLowerCase();
  const classFilter = options.statusClass ?? null;

  if (needle.length === 0 && classFilter == null) {
    return [...lines];
  }

  return lines.filter((line) => {
    if (needle.length > 0) {
      const haystack = options.caseSensitive ? line : line.toLowerCase();
      if (!haystack.includes(needle)) {
        return false;
      }
    }
    if (classFilter != null) {
      const code = statusCodeOf(line);
      if (code == null || statusClassOf(code) !== classFilter) {
        return false;
      }
    }
    return true;
  });
}

export interface AppendedLog {
  lines: string[];
  /** Number of new lines appended by the latest chunk. */
  appended: number;
}

/**
 * Append a freshly fetched older chunk before the loaded lines, keeping the
 * order oldest → newest. Duplicate boundary lines are dropped once.
 */
export function prependOlderLines(
  loaded: readonly string[],
  older: readonly string[],
): AppendedLog {
  const boundary =
    older.length > 0 && loaded.length > 0 && older[older.length - 1] === loaded[0];
  const fresh = boundary ? older.slice(0, -1) : [...older];
  return { appended: fresh.length, lines: [...fresh, ...loaded] };
}
