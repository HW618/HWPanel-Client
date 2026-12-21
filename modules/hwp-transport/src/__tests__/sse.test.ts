import type { HwpEventStreamEvent, HwpEventStreamRequest } from '../HwpTransportModule';
import {
  decodeBase64Utf8,
  decodeLogData,
  isEventStreamContentType,
  MAX_BUFFERED_STREAM_CHUNKS,
  type NativeEventStreamClient,
  openLogStream,
  readLogStream,
  SseParser,
} from '../sse';

const b64 = (value: string) => Buffer.from(value, 'utf8').toString('base64');

function asciiStream(chunks: string[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(
          new Uint8Array(Array.from(chunk, (character) => character.charCodeAt(0))),
        );
      }
      controller.close();
    },
  });
}

function createFakeStreamClient(
  onOpen?: (
    request: HwpEventStreamRequest,
    id: string,
    emit: (event: HwpEventStreamEvent) => void,
  ) => void | Promise<void>,
) {
  const opened: HwpEventStreamRequest[] = [];
  const closed: string[] = [];
  const listeners = new Set<(event: HwpEventStreamEvent) => void>();
  let sequence = 0;

  const emit = (event: HwpEventStreamEvent) => {
    for (const listener of Array.from(listeners)) {
      listener(event);
    }
  };

  const client: NativeEventStreamClient = {
    async openEventStream(input) {
      opened.push(input);
      sequence += 1;
      const id = `sse-${sequence}`;
      await onOpen?.(input, id, emit);
      return id;
    },
    async closeEventStream(id) {
      closed.push(id);
    },
    addEventStreamListener(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  return {
    client,
    closed,
    emit,
    listenerCount: () => listeners.size,
    opened,
  };
}

describe('SseParser', () => {
  it('parses multiple events in one chunk', () => {
    const parser = new SseParser();
    const events = parser.feed('data: YQ==\n\ndata: Yg==\n\n');

    expect(events).toEqual([
      { event: 'message', data: 'YQ==' },
      { event: 'message', data: 'Yg==' },
    ]);
  });

  it('handles chunks split mid-event and CRLF framing', () => {
    const parser = new SseParser();

    expect(parser.feed('data: YQ')).toEqual([]);
    expect(parser.feed('==\r\n\r\n')).toEqual([{ event: 'message', data: 'YQ==' }]);
  });

  it('joins multi-line data and ignores comments', () => {
    const parser = new SseParser();
    const events = parser.feed(': keep-alive\nevent: log\ndata: YQ==\ndata: Yg==\n\n');

    expect(events).toEqual([{ event: 'log', data: 'YQ==\nYg==' }]);
  });

  it('flushes a trailing event at EOF', () => {
    const parser = new SseParser();
    parser.feed('data: YQ==');

    expect(parser.flush()).toEqual([{ event: 'message', data: 'YQ==' }]);
  });
});

describe('isEventStreamContentType', () => {
  it('accepts text/event-stream with optional parameters and case differences', () => {
    expect(isEventStreamContentType('text/event-stream')).toBe(true);
    expect(isEventStreamContentType('text/event-stream; charset=utf-8')).toBe(true);
    expect(isEventStreamContentType('TEXT/EVENT-STREAM;charset=UTF-8')).toBe(true);
  });

  it('rejects non-event-stream or empty content types', () => {
    expect(isEventStreamContentType('application/json')).toBe(false);
    expect(isEventStreamContentType('text/event-stream-extra')).toBe(false);
    expect(isEventStreamContentType('')).toBe(false);
    expect(isEventStreamContentType(null)).toBe(false);
    expect(isEventStreamContentType(undefined)).toBe(false);
  });
});

describe('base64 log decoding', () => {
  it('decodes single and multi-line payloads to UTF-8', () => {
    expect(decodeBase64Utf8(b64('hello'))).toBe('hello');
    expect(decodeLogData(`${b64('line 1')}\n${b64('line 2')}`)).toBe('line 1\nline 2');
  });

  it('decodes Chinese log text', () => {
    const chinese = String.fromCharCode(0x65e5, 0x5fd7, 0x884c);
    expect(decodeBase64Utf8(b64(chinese))).toBe(chinese);
  });

  it('rejects malformed base64', () => {
    expect(decodeBase64Utf8('not base64!')).toBeNull();
    expect(decodeBase64Utf8('abc')).toBeNull();
  });
});

describe('readLogStream', () => {
  it('yields decoded log lines until the stream ends', async () => {
    const stream = asciiStream([`data: ${b64('hello')}\n\n`, `data: ${b64('world')}\n\n`]);

    const lines: string[] = [];
    for await (const line of readLogStream(stream)) {
      lines.push(line);
    }

    expect(lines).toEqual(['hello', 'world']);
  });

  it('flushes the last event when EOF has no blank line', async () => {
    const stream = asciiStream([`data: ${b64('tail')}`]);

    const lines: string[] = [];
    for await (const line of readLogStream(stream)) {
      lines.push(line);
    }

    expect(lines).toEqual(['tail']);
  });

  it('stops promptly when the signal aborts', async () => {
    const controller = new AbortController();
    const stream = new ReadableStream<Uint8Array>({
      start(streamController) {
        streamController.enqueue(
          new Uint8Array(
            Array.from(`data: ${b64('first')}\n\n`, (character) => character.charCodeAt(0)),
          ),
        );
        // Intentionally never closes: mirrors a follow=true connection.
      },
    });

    const iterator = readLogStream(stream, { signal: controller.signal });
    await expect(iterator.next()).resolves.toEqual({ done: false, value: 'first' });

    const pending = iterator.next();
    controller.abort();

    await expect(pending).resolves.toEqual({ done: true, value: undefined });
  });
});

describe('openLogStream (native SSE)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn(() => {
      throw new Error('global fetch must never be called for SSE log streaming');
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('streams chunks through the native client without touching global fetch', async () => {
    const fake = createFakeStreamClient((_input, id, emit) => {
      queueMicrotask(() => {
        emit({ contentType: 'text/event-stream; charset=utf-8', id, status: 200, type: 'open' });
        emit({ data: `data: ${b64('first')}\n\n`, id, type: 'chunk' });
        emit({ data: `data: ${b64('ignored')}\n\n`, id: 'other-stream', type: 'chunk' });
        emit({ data: `data: ${b64('second')}`, id, type: 'chunk' });
        emit({ id, type: 'close' });
      });
    });

    const iterator = await openLogStream('https://panel.example.com/api/v2/containers/search/log', {
      allowSelfSigned: true,
      headers: {
        accept: 'application/json',
        'Accept-Language': 'zh-CN',
        '1Panel-Token': 'secret-token',
      },
      streamClient: fake.client,
    });

    const lines: string[] = [];
    for await (const line of iterator) {
      lines.push(line);
    }

    expect(global.fetch).not.toHaveBeenCalled();
    expect(lines).toEqual(['first', 'second']);
    expect(fake.opened).toEqual([
      {
        allowSelfSigned: true,
        headers: {
          Accept: 'text/event-stream',
          'Accept-Language': 'zh-CN',
          '1Panel-Token': 'secret-token',
        },
        url: 'https://panel.example.com/api/v2/containers/search/log',
      },
    ]);
    expect(fake.listenerCount()).toBe(0);
  });

  it('defaults allowSelfSigned to false and handles synchronous early events', async () => {
    const fake = createFakeStreamClient((_input, id, emit) => {
      // Simulate native emitting open + chunk + close before openEventStream promise settles.
      emit({ contentType: 'text/event-stream', id, status: 200, type: 'open' });
      emit({ data: `data: ${b64('early')}\n\n`, id, type: 'chunk' });
      emit({ id, type: 'close' });
    });

    const iterator = await openLogStream('https://panel.example.com/api/v2/containers/search/log', {
      streamClient: fake.client,
    });

    const lines: string[] = [];
    for await (const line of iterator) {
      lines.push(line);
    }

    expect(fake.opened[0]?.allowSelfSigned).toBe(false);
    expect(lines).toEqual(['early']);
    expect(fake.listenerCount()).toBe(0);
  });

  it('fails visibly instead of buffering unboundedly when the consumer stalls', async () => {
    const fake = createFakeStreamClient((_input, id, emit) => {
      emit({ contentType: 'text/event-stream', id, status: 200, type: 'open' });
      for (let index = 0; index < MAX_BUFFERED_STREAM_CHUNKS + 5; index += 1) {
        emit({ data: `data: ${b64(`line-${index}`)}\n\n`, id, type: 'chunk' });
      }
    });

    const iterator = await openLogStream('https://panel.example.com/api/v2/containers/search/log', {
      streamClient: fake.client,
    });

    const lines: string[] = [];
    await expect(async () => {
      for await (const line of iterator) {
        lines.push(line);
      }
    }).rejects.toThrow('Log stream buffer overflow');
    expect(lines).toHaveLength(MAX_BUFFERED_STREAM_CHUNKS);
    expect(fake.closed).toEqual(['sse-1']);
  });

  it('rejects non-2xx status and closes the native stream', async () => {
    const fake = createFakeStreamClient((_input, id, emit) => {
      queueMicrotask(() => {
        emit({
          contentType: 'text/event-stream',
          id,
          status: 401,
          type: 'open',
        });
      });
    });

    await expect(
      openLogStream('https://panel.example.com/api/v2/containers/search/log', {
        streamClient: fake.client,
      }),
    ).rejects.toThrow(/status: 401/);

    expect(fake.closed).toEqual(['sse-1']);
    expect(fake.listenerCount()).toBe(0);
  });

  it('rejects invalid content-type (panel fake-success) and cleans up', async () => {
    const fake = createFakeStreamClient((_input, id, emit) => {
      queueMicrotask(() => {
        emit({
          contentType: 'application/json',
          errorCode: 'content-type',
          errorMessage: 'Unexpected log response content-type: application/json',
          id,
          status: 200,
          type: 'error',
        });
      });
    });

    await expect(
      openLogStream('https://panel.example.com/api/v2/containers/search/log', {
        streamClient: fake.client,
      }),
    ).rejects.toThrow(/content-type/);

    expect(fake.listenerCount()).toBe(0);
  });

  it('cancels and cleans up native stream when signal aborts mid-stream', async () => {
    const controller = new AbortController();
    const fake = createFakeStreamClient((_input, id, emit) => {
      queueMicrotask(() => {
        emit({ contentType: 'text/event-stream', id, status: 200, type: 'open' });
        emit({ data: `data: ${b64('live-1')}\n\n`, id, type: 'chunk' });
      });
    });

    const iterator = await openLogStream('https://panel.example.com/api/v2/containers/search/log', {
      signal: controller.signal,
      streamClient: fake.client,
    });

    await expect(iterator.next()).resolves.toEqual({ done: false, value: 'live-1' });

    const pending = iterator.next();
    controller.abort();

    await expect(pending).resolves.toEqual({ done: true, value: undefined });
    expect(fake.closed).toEqual(['sse-1']);
    expect(fake.listenerCount()).toBe(0);
  });

  it('cancels and cleans up native stream when consumer breaks early', async () => {
    const fake = createFakeStreamClient((_input, id, emit) => {
      queueMicrotask(() => {
        emit({ contentType: 'text/event-stream', id, status: 200, type: 'open' });
        emit({ data: `data: ${b64('line-1')}\n\n`, id, type: 'chunk' });
        emit({ data: `data: ${b64('line-2')}\n\n`, id, type: 'chunk' });
      });
    });

    const iterator = await openLogStream('https://panel.example.com/api/v2/containers/search/log', {
      streamClient: fake.client,
    });

    const received: string[] = [];
    for await (const line of iterator) {
      received.push(line);
      break;
    }

    expect(received).toEqual(['line-1']);
    expect(fake.closed).toEqual(['sse-1']);
    expect(fake.listenerCount()).toBe(0);
  });

  it('does not open native stream if signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const fake = createFakeStreamClient();

    await expect(
      openLogStream('https://panel.example.com/api/v2/containers/search/log', {
        signal: controller.signal,
        streamClient: fake.client,
      }),
    ).rejects.toThrow('aborted');

    expect(fake.opened).toHaveLength(0);
    expect(fake.listenerCount()).toBe(0);
  });

  it('closes native stream if aborted while openEventStream is in flight', async () => {
    const controller = new AbortController();
    let releaseOpen: () => void = () => undefined;
    const fake = createFakeStreamClient(async () => {
      await new Promise<void>((resolve) => {
        releaseOpen = resolve;
      });
    });

    const pendingOpen = openLogStream('https://panel.example.com/api/v2/containers/search/log', {
      signal: controller.signal,
      streamClient: fake.client,
    });

    controller.abort();
    releaseOpen();

    await expect(pendingOpen).rejects.toThrow('aborted');
    expect(fake.closed).toEqual(['sse-1']);
    expect(fake.listenerCount()).toBe(0);
  });
});
