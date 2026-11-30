import Storage from 'expo-sqlite/kv-store';

import { useThemeStore } from '../store';

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn() },
}));

const storage = Storage as unknown as { getItem: jest.Mock; setItem: jest.Mock };

beforeEach(() => {
  storage.getItem.mockReset();
  storage.setItem.mockReset();
  useThemeStore.setState({ mode: 'system' });
});

describe('theme preference store', () => {
  it('defaults to the system mode', () => {
    expect(useThemeStore.getState().mode).toBe('system');
  });

  it('persists an explicit mode', () => {
    useThemeStore.getState().setMode('dark');
    expect(useThemeStore.getState().mode).toBe('dark');
    expect(storage.setItem).toHaveBeenCalledWith('hwpanel.prefs.themeMode', '"dark"');
  });

  it('hydrates a saved mode and ignores corrupt values', async () => {
    storage.getItem.mockResolvedValueOnce(JSON.stringify('light'));
    await useThemeStore.getState().hydrate();
    expect(useThemeStore.getState().mode).toBe('light');

    storage.getItem.mockResolvedValueOnce('{"mode":"sepia"}');
    await useThemeStore.getState().hydrate();
    expect(useThemeStore.getState().mode).toBe('light');

    storage.getItem.mockResolvedValueOnce(JSON.stringify('sepia'));
    await useThemeStore.getState().hydrate();
    expect(useThemeStore.getState().mode).toBe('light');
  });

  it('keeps the current mode when nothing is saved', async () => {
    storage.getItem.mockResolvedValueOnce(null);
    await useThemeStore.getState().hydrate();
    expect(useThemeStore.getState().mode).toBe('system');
  });
});
