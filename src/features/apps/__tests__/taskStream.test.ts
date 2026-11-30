import { createTaskStream, type TaskReadResult, type TaskStreamEvent } from '../taskStream';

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
});
