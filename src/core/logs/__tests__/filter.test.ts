import {
  filterLogLines,
  prependOlderLines,
  splitLogLines,
  statusClassOf,
  statusCodeOf,
  tailLines,
} from '../filter';

describe('splitLogLines', () => {
  it('handles LF and CRLF and drops only the trailing newline', () => {
    expect(splitLogLines('a\nb\n')).toEqual(['a', 'b']);
    expect(splitLogLines('a\r\nb\r\n')).toEqual(['a', 'b']);
    expect(splitLogLines('a\n\nb')).toEqual(['a', '', 'b']);
  });

  it('returns an empty array for empty text', () => {
    expect(splitLogLines('')).toEqual([]);
  });
});

describe('tailLines', () => {
  it('keeps the last N lines in order', () => {
    expect(tailLines(['1', '2', '3', '4'], 2)).toEqual(['3', '4']);
  });

  it('returns everything when the window is larger', () => {
    expect(tailLines(['1', '2'], 50)).toEqual(['1', '2']);
  });

  it('returns nothing for a non-positive count', () => {
    expect(tailLines(['1', '2'], 0)).toEqual([]);
    expect(tailLines(['1', '2'], -1)).toEqual([]);
  });
});

describe('statusCodeOf', () => {
  it('reads the first HTTP status token', () => {
    expect(statusCodeOf('10.0.0.1 - - [01/Dec/2026] "GET / HTTP/1.1" 502 123')).toBe(502);
    expect(statusCodeOf('upstream returned 404')).toBe(404);
  });

  it('ignores non-status numbers', () => {
    expect(statusCodeOf('listening on port 8080')).toBeNull();
    expect(statusCodeOf('timeout after 30s')).toBeNull();
  });

  it('does not read the leading client IP as the status', () => {
    const line =
      '192.168.139.3 - - [01/Dec/2026:23:02:08 +0800] "GET / HTTP/1.1" 502 707 "-" "curl/8.7.1"';
    expect(statusCodeOf(line)).toBe(502);
    expect(
      statusCodeOf(
        '10.0.0.1 - - [01/Dec/2026:23:02:08 +0800] "GET / HTTP/1.1" 200 707 "-" "curl/8.7.1"',
      ),
    ).toBe(200);
  });

  it('maps classes at the boundaries', () => {
    expect(statusClassOf(200)).toBe('2xx');
    expect(statusClassOf(399)).toBe('3xx');
    expect(statusClassOf(404)).toBe('4xx');
    expect(statusClassOf(599)).toBe('5xx');
    expect(statusClassOf(99)).toBeNull();
    expect(statusClassOf(600)).toBeNull();
  });
});

describe('filterLogLines', () => {
  const lines = [
    'GET /a 200',
    'GET /b 302',
    'POST /c 404',
    'GET /d 500',
    'Error: boom',
  ];

  it('returns a copy when no filter is set', () => {
    const result = filterLogLines(lines);
    expect(result).toEqual(lines);
    expect(result).not.toBe(lines);
  });

  it('filters keywords case-insensitively', () => {
    expect(filterLogLines(lines, { keyword: 'get' })).toHaveLength(3);
    expect(filterLogLines(lines, { keyword: 'GET', caseSensitive: true })).toHaveLength(3);
    expect(filterLogLines(lines, { keyword: 'error' })).toEqual(['Error: boom']);
  });

  it('filters access-log status classes only when provided', () => {
    expect(filterLogLines(lines, { statusClass: '5xx' })).toEqual(['GET /d 500']);
    expect(filterLogLines(lines, { statusClass: '4xx', keyword: 'post' })).toEqual([
      'POST /c 404',
    ]);
  });
});

describe('prependOlderLines', () => {
  it('drops a duplicated boundary line once', () => {
    expect(prependOlderLines(['3', '4'], ['1', '2', '3'])).toEqual({
      appended: 2,
      lines: ['1', '2', '3', '4'],
    });
  });

  it('keeps all older lines when there is no duplicate', () => {
    expect(prependOlderLines(['3'], ['1', '2'])).toEqual({ appended: 2, lines: ['1', '2', '3'] });
  });
});
