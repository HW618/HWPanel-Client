import { useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/**
 * Polling lifecycle (contracts/domain/thresholds.md §2, AC-03.3):
 * poll only while the screen is focused **and** the app is in the foreground.
 *
 * Queries use the returned flag as `enabled`. Live queries keep `staleTime: 0`,
 * so re-enabling them refetches immediately and then resumes the interval
 * (AC-03.3). List queries keep the shared cache window: a quick focus change
 * reuses their data and the next interval refreshes it.
 */

export const OVERVIEW_POLL_MS = 5000;

export interface PollingGateState {
  appState: AppStateStatus;
  focused: boolean;
}

export function isPollingActive({ appState, focused }: PollingGateState): boolean {
  return focused && appState === 'active';
}

/** `refetchInterval` value for a gated query. */
export function pollingInterval(active: boolean, intervalMs: number): number | false {
  return active ? intervalMs : false;
}

/**
 * Jest renders `AppState.currentState` as a mock function, so anything that is
 * not a real status string falls back to `active` (the launch state).
 */
function currentStatus(): AppStateStatus {
  return typeof AppState.currentState === 'string' ? AppState.currentState : 'active';
}

export function usePollingGate(focused: boolean): boolean {
  // `currentState` is undefined before the native bridge reports; the app is
  // in the foreground at that point, so assume active.
  const [appState, setAppState] = useState<AppStateStatus>(currentStatus);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) =>
      setAppState(typeof next === 'string' ? next : 'active'),
    );
    return () => subscription.remove();
  }, []);

  return isPollingActive({ appState, focused });
}
