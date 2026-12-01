import { createPanelError } from '@/core/errors/catalogue';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { appendLogLines, MAX_LOG_LINES } from '@/core/logging/logBuffer';

import {
  createTaskStream,
  normalizeTaskStatus,
  type TaskReadResult,
  type TaskStreamEvent,
} from '../taskStream';

function readerOf(results: TaskReadResult[]) {
  let index = 0;
  return jest.fn(async () => {
    const result = results[Math.min(index, results.length - 1)];
    index += 1;
    return result!;
  });
}

describe('createTaskStream', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('emits the initial log, then polls every 3s and stops on success', async () => {
    const read = readerOf([
      { lines: ['a', 'b'], taskStatus: 'Executing', totalLines: 2 },
      { lines: ['a', 'b', 'c'], taskStatus: 'Success', totalLines: 3 },
    ]);
    const stream = createTaskStream(read);
    const events: TaskStreamEvent[] = [];

    stream.subscribe('task-1', (event) => events.push(event));
    await jest.advanceTimersByTimeAsync(0);
    expect(events).toEqual([
      { kind: 'log', lines: ['a', 'b'] },
      { kind: 'status', status: 'running' },
    ]);

    await jest.advanceTimersByTimeAsync(3000);
    expect(events.slice(2)).toEqual([
      { kind: 'log', lines: ['c'] },
      { kind: 'status', status: 'success' },
    ]);

    const calls = read.mock.calls.length;
    await jest.advanceTimersByTimeAsync(9000);
    expect(read).toHaveBeenCalledTimes(calls);
  });

  it('stops on failure', async () => {
    const read = readerOf([{ lines: [], taskStatus: 'Failed', totalLines: 0 }]);
    const stream = createTaskStream(read);
    const events: TaskStreamEvent[] = [];

    stream.subscribe('task-2', (event) => events.push(event));
    await jest.advanceTimersByTimeAsync(0);

    expect(events).toEqual([{ kind: 'status', status: 'failed' }]);
    await jest.advanceTimersByTimeAsync(6000);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('cancels polling after unsubscribe', async () => {
    const read = readerOf([{ lines: ['a'], taskStatus: 'Executing', totalLines: 1 }]);
    const stream = createTaskStream(read);

    const stop = stream.subscribe('task-3', () => {});
    await jest.advanceTimersByTimeAsync(0);
    stop();
    await jest.advanceTimersByTimeAsync(9000);

    expect(read).toHaveBeenCalledTimes(1);
  });

  it('treats empty or pending statuses as running rather than terminal failure', () => {
    expect(normalizeTaskStatus('')).toBe('running');
    expect(normalizeTaskStatus('Executing')).toBe('running');
    expect(normalizeTaskStatus('Pending')).toBe('running');
    expect(normalizeTaskStatus('Success')).toBe('success');
    expect(normalizeTaskStatus('Failed')).toBe('failed');
  });

  it('retries transient read errors without marking the task failed and recovers', async () => {
    const networkError = new PanelRequestError(createPanelError({ kind: 'network' }));
    const read = jest
      .fn<Promise<TaskReadResult>, [string]>()
      .mockResolvedValueOnce({ lines: ['a', 'b'], taskStatus: 'Executing', totalLines: 2 })
      .mockRejectedValueOnce(networkError)
      .mockResolvedValueOnce({ lines: ['a', 'b', 'c'], taskStatus: 'Success', totalLines: 3 });

    const stream = createTaskStream(read);
    const events: TaskStreamEvent[] = [];

    stream.subscribe('task-retry', (event) => events.push(event));
    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(3000);

    expect(events).toEqual([
      { kind: 'log', lines: ['a', 'b'] },
      { kind: 'status', status: 'running' },
      { error: networkError, kind: 'error', retrying: true },
    ]);

    await jest.advanceTimersByTimeAsync(3000);
    expect(events.slice(3)).toEqual([
      { kind: 'log', lines: ['c'] },
      { kind: 'status', status: 'success' },
    ]);
  });

  it('pauses auto-polling after maxRetries without emitting failed status', async () => {
    const networkError = new PanelRequestError(createPanelError({ kind: 'network' }));
    const read = jest.fn<Promise<TaskReadResult>, [string]>().mockRejectedValue(networkError);

    const stream = createTaskStream(read, { maxRetries: 2 });
    const events: TaskStreamEvent[] = [];

    stream.subscribe('task-exhaust', (event) => events.push(event));
    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(3000);
    await jest.advanceTimersByTimeAsync(3000);
    await jest.advanceTimersByTimeAsync(9000);

    expect(read).toHaveBeenCalledTimes(3);
    expect(events).toEqual([
      { error: networkError, kind: 'error', retrying: true },
      { error: networkError, kind: 'error', retrying: true },
      { error: networkError, kind: 'error', retrying: false },
    ]);
    expect(events.some((event) => event.kind === 'status' && event.status === 'failed')).toBe(
      false,
    );
  });

  it('stops auto-retrying immediately for non-retryable PanelRequestError without failing the task', async () => {
    const authError = new PanelRequestError(createPanelError({ kind: 'auth' }));
    const read = jest.fn<Promise<TaskReadResult>, [string]>().mockRejectedValue(authError);

    const stream = createTaskStream(read);
    const events: TaskStreamEvent[] = [];

    stream.subscribe('task-auth', (event) => events.push(event));
    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(9000);

    expect(read).toHaveBeenCalledTimes(1);
    expect(events).toEqual([{ error: authError, kind: 'error', retrying: false }]);
  });

  it('preserves absolute line offset beyond MAX_LOG_LINES and supports resuming', async () => {
    const makeLines = (start: number, count: number) =>
      Array.from({ length: count }, (_, idx) => `L${start + idx}`);

    const read = readerOf([
      { lines: makeLines(1, 500), taskStatus: 'Executing', totalLines: 500 },
      { lines: makeLines(501, 500), taskStatus: 'Executing', totalLines: 1000 },
      { lines: makeLines(701, 500), taskStatus: 'Executing', totalLines: 1200 },
      { lines: makeLines(706, 500), taskStatus: 'Success', totalLines: 1205 },
    ]);

    let buffer: string[] = [];
    let offset = 0;
    const stream = createTaskStream(read, {
      onOffsetChange: (next) => {
        offset = next;
      },
    });

    stream.subscribe('task-long', (event) => {
      if (event.kind === 'log') {
        buffer = appendLogLines(buffer, event.lines);
      }
    });

    await jest.advanceTimersByTimeAsync(0);
    await jest.advanceTimersByTimeAsync(3000);
    await jest.advanceTimersByTimeAsync(3000);
    await jest.advanceTimersByTimeAsync(3000);

    expect(offset).toBe(1205);
    expect(buffer).toHaveLength(MAX_LOG_LINES);
    expect(buffer[0]).toBe('L206');
    expect(buffer.at(-1)).toBe('L1205');

    // Resuming from saved absolute offset emits only lines beyond 1205.
    const resumedRead = readerOf([
      { lines: makeLines(708, 500), taskStatus: 'Success', totalLines: 1207 },
    ]);
    const resumedEvents: TaskStreamEvent[] = [];
    createTaskStream(resumedRead, { initialOffset: offset }).subscribe('task-long', (event) =>
      resumedEvents.push(event),
    );
    await jest.advanceTimersByTimeAsync(0);

    expect(resumedEvents).toEqual([
      { kind: 'log', lines: ['L1206', 'L1207'] },
      { kind: 'status', status: 'success' },
    ]);
  });
});
