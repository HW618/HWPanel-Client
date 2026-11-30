import { appendLogLines, countMatches, lastLines, MAX_LOG_LINES } from '../logBuffer';

describe('appendLogLines', () => {
  it('appends decoded chunks and splits embedded newlines', () => {
    expect(appendLogLines(['a'], ['b\nc'])).toEqual(['a', 'b', 'c']);
  });

  it('keeps a bounded ring so long sessions do not grow memory', () => {
    const lines = Array.from({ length: MAX_LOG_LINES }, (_, index) => `l${index}`);
    const next = appendLogLines(lines, ['new']);

    expect(next).toHaveLength(MAX_LOG_LINES);
    expect(next[0]).toBe('l1');
    expect(next.at(-1)).toBe('new');
  });
});

describe('lastLines', () => {
  it('returns the requested tail', () => {
    expect(lastLines(['1', '2', '3'], 2)).toEqual(['2', '3']);
    expect(lastLines(['1'], 0)).toEqual([]);
  });
});

describe('countMatches', () => {
  it('counts case-insensitive occurrences per line', () => {
    expect(countMatches(['Error: error', 'ok', 'ERROR'], 'error')).toBe(2);
    expect(countMatches(['x'], '  ')).toBe(0);
  });
});
