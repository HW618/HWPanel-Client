import Storage from 'expo-sqlite/kv-store';

import {
  DEFAULT_POLL_INTERVAL,
  isPollInterval,
  pollIntervalMs,
  usePollingStore,
} from '../preferences';

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn() },
}));

const storage = Storage as unknown as { getItem: jest.Mock; setItem: jest.Mock };

beforeEach(() => {
  storage.getItem.mockReset();
  storage.setItem.mockReset();
  usePollingStore.setState({ hydrated: false, interval: DEFAULT_POLL_INTERVAL });
});

describe('polling preferences', () => {
  it('maps stored intervals to refetchInterval values', () => {
    expect(pollIntervalMs(3000)).toBe(3000);
    expect(pollIntervalMs(10000)).toBe(10000);
    expect(pollIntervalMs('manual')).toBe(false);
  });

  it('accepts only the four supported values', () => {
    expect([3000, 5000, 10000, 'manual'].every(isPollInterval)).toBe(true);
    expect(isPollInterval(1500)).toBe(false);
    expect(isPollInterval('hourly')).toBe(false);
  });

  it('hydrates from the store and keeps the default when nothing is saved', async () => {
    storage.getItem.mockResolvedValueOnce(JSON.stringify(10000));
    await usePollingStore.getState().hydrate();
    expect(usePollingStore.getState()).toMatchObject({ hydrated: true, interval: 10000 });

    storage.getItem.mockResolvedValueOnce(null);
    await usePollingStore.getState().hydrate();
    expect(usePollingStore.getState()).toMatchObject({ hydrated: true, interval: 10000 });
  });

  it('ignores corrupt saved values', async () => {
    storage.getItem.mockResolvedValueOnce('{not json');
    await usePollingStore.getState().hydrate();
    expect(usePollingStore.getState().interval).toBe(DEFAULT_POLL_INTERVAL);

    storage.getItem.mockResolvedValueOnce(JSON.stringify(42));
    await usePollingStore.getState().hydrate();
    expect(usePollingStore.getState().interval).toBe(DEFAULT_POLL_INTERVAL);
  });

  it('persists the chosen interval', () => {
    usePollingStore.getState().setInterval('manual');
    expect(usePollingStore.getState().interval).toBe('manual');
    expect(storage.setItem).toHaveBeenCalledWith('hwpanel.prefs.pollInterval', '"manual"');
  });
});
