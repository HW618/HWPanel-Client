/**
 * Counter deltas between two polls become transfer rates. The panel returns
 * cumulative byte counters (contracts/api/monitor.md §2), so a rate needs the
 * previous sample; the first poll after entry shows zero instead of a spike.
 */

export interface RateSample {
  /** Client timestamp in ms when the sample was read. */
  at: number;
  sent: number;
  recv: number;
  read: number;
  write: number;
}

export interface TransferRates {
  up: number;
  down: number;
  read: number;
  write: number;
}

const ZERO: TransferRates = { down: 0, read: 0, up: 0, write: 0 };

export function ratesFrom(previous: RateSample | null, current: RateSample): TransferRates {
  if (previous == null) {
    return ZERO;
  }
  const seconds = (current.at - previous.at) / 1000;
  if (seconds <= 0) {
    return ZERO;
  }
  const delta = (next: number, last: number) => Math.max(0, next - last) / seconds;

  return {
    down: delta(current.recv, previous.recv),
    read: delta(current.read, previous.read),
    up: delta(current.sent, previous.sent),
    write: delta(current.write, previous.write),
  };
}
