import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';

/** Overview / drill-down refresh preference (contracts/domain/thresholds.md §2). */
export type PollInterval = 3000 | 5000 | 10000 | 'manual';

export const POLL_INTERVALS: readonly PollInterval[] = [3000, 5000, 10000, 'manual'];
export const DEFAULT_POLL_INTERVAL: PollInterval = 5000;

const POLL_KEY = 'hwpanel.prefs.pollInterval';

export function isPollInterval(value: unknown): value is PollInterval {
  return value === 'manual' || value === 3000 || value === 5000 || value === 10000;
}

/** `manual` disables the timer (`refetchInterval: false`). */
export function pollIntervalMs(interval: PollInterval): number | false {
  return interval === 'manual' ? false : interval;
}

interface PollingStore {
  interval: PollInterval;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setInterval: (interval: PollInterval) => void;
}

async function readInterval(): Promise<PollInterval | null> {
  try {
    const raw = await Storage.getItem(POLL_KEY);
    if (raw == null) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return isPollInterval(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export const usePollingStore = create<PollingStore>((set) => ({
  hydrated: false,
  interval: DEFAULT_POLL_INTERVAL,
  hydrate: async () => {
    const stored = await readInterval();
    set({ hydrated: true, ...(stored != null ? { interval: stored } : {}) });
  },
  setInterval: (interval) => {
    set({ interval });
    void Storage.setItem(POLL_KEY, JSON.stringify(interval));
  },
}));

/** Value for `refetchInterval`: ms, or false for manual refresh. */
export function useOverviewPollMs(): number | false {
  return pollIntervalMs(usePollingStore((state) => state.interval));
}
