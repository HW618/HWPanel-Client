import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { isPollingActive, pollingInterval, usePollingGate } from '../polling';

type Listener = (state: AppStateStatus) => void;

function mockAppState(initial: AppStateStatus) {
  const listeners: Listener[] = [];
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    value: initial,
  });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, handler) => {
    if (type === 'change') {
      listeners.push(handler as Listener);
    }
    return { remove: jest.fn() } as never;
  });
  return {
    emit(state: AppStateStatus) {
      Object.defineProperty(AppState, 'currentState', { configurable: true, value: state });
      listeners.forEach((listener) => listener(state));
    },
  };
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('isPollingActive', () => {
  it('requires both a focused screen and an active app', () => {
    expect(isPollingActive({ appState: 'active', focused: true })).toBe(true);
    expect(isPollingActive({ appState: 'active', focused: false })).toBe(false);
    expect(isPollingActive({ appState: 'background', focused: true })).toBe(false);
    expect(isPollingActive({ appState: 'inactive', focused: true })).toBe(false);
  });
});

describe('pollingInterval', () => {
  it('returns the interval only while active', () => {
    expect(pollingInterval(true, 5000)).toBe(5000);
    expect(pollingInterval(false, 5000)).toBe(false);
  });
});

describe('usePollingGate', () => {
  it('follows app foreground changes', () => {
    const app = mockAppState('active');
    const { result } = renderHook(() => usePollingGate(true));

    expect(result.current).toBe(true);

    act(() => app.emit('background'));
    expect(result.current).toBe(false);

    act(() => app.emit('active'));
    expect(result.current).toBe(true);
  });

  it('follows screen focus changes', () => {
    mockAppState('active');
    const { result, rerender } = renderHook(
      ({ focused }: { focused: boolean }) => usePollingGate(focused),
      {
        initialProps: { focused: false },
      },
    );

    expect(result.current).toBe(false);

    rerender({ focused: true });
    expect(result.current).toBe(true);

    rerender({ focused: false });
    expect(result.current).toBe(false);
  });

  it('removes the AppState listener on unmount', () => {
    mockAppState('active');
    const remove = jest.fn();
    (AppState.addEventListener as jest.Mock).mockReturnValue({ remove });

    const { unmount } = renderHook(() => usePollingGate(true));
    unmount();

    expect(remove).toHaveBeenCalled();
  });
});
