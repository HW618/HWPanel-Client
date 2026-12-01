import { appendLogLines, countMatches, lastLines, MAX_LOG_LINES } from '../logBuffer';

describe('shared logBuffer', () => {
  it('appends chunks, splits embedded newlines and caps at MAX_LOG_LINES', () => {
    expect(appendLogLines(['a'], ['b\nc'])).toEqual(['a', 'b', 'c']);

    const full = Array.from({ length: MAX_LOG_LINES }, (_, index) => `line-${index + 1}`);
    const next = appendLogLines(full, ['line-1001', 'line-1002']);

    expect(MAX_LOG_LINES).toBe(1000);
    expect(next).toHaveLength(MAX_LOG_LINES);
    expect(next[0]).toBe('line-3');
    expect(next.at(-1)).toBe('line-1002');
  });

  it('returns tail lines and counts case-insensitive matches', () => {
    expect(lastLines(['1', '2', '3'], 2)).toEqual(['2', '3']);
    expect(lastLines(['1'], 0)).toEqual([]);
    expect(countMatches(['Error: one', 'ok', 'ERROR'], 'error')).toBe(2);
    expect(countMatches(['x'], '   ')).toBe(0);
  });
});
