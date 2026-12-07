/**
 * R3 certificate renewal state machine (docs/design/roadmap-prototype.md §5.6).
 *
 * A successful `POST /websites/ssl/obtain` only means "request accepted"; the
 * panel issues asynchronously. The UI may never jump from accepted to success,
 * and a timed-out poll stays "result pending" until the same certificate is
 * re-read and shows a new expiry date.
 */

export type RenewPhase = 'idle' | 'accepted' | 'issuing' | 'pending' | 'confirmed' | 'failed';

export interface RenewState {
  phase: RenewPhase;
  attempts: number;
  error?: string;
}

export type RenewEvent =
  | { type: 'submit' }
  | { type: 'accepted' }
  | { type: 'poll'; expireDate: string; status: string }
  | { type: 'timeout' }
  | { type: 'error'; message: string }
  | { type: 'reset' };

export const RENEW_POLL_MS = 3000;
export const RENEW_MAX_POLLS = 10;

export const INITIAL_RENEW_STATE: RenewState = { attempts: 0, phase: 'idle' };

function isSettled(status: string): boolean {
  return status.toLowerCase() === 'ready';
}

function hasFailed(status: string): boolean {
  return /fail|error/i.test(status);
}

/**
 * @param previousExpireDate expiry before the request; a matching value after
 *   polling means the panel has not finished (or did nothing), so the state
 *   stays pending instead of claiming success.
 */
export function nextRenewState(
  state: RenewState,
  event: RenewEvent,
  previousExpireDate: string,
): RenewState {
  switch (event.type) {
    case 'submit':
      return state.phase === 'accepted' || state.phase === 'issuing'
        ? state
        : { attempts: 0, phase: 'accepted' };
    case 'accepted':
      return { attempts: 0, phase: 'issuing' };
    case 'error':
      return { attempts: state.attempts, error: event.message, phase: 'failed' };
    case 'timeout':
      return { attempts: state.attempts, phase: 'pending' };
    case 'reset':
      return INITIAL_RENEW_STATE;
    case 'poll': {
      if (hasFailed(event.status)) {
        return { attempts: state.attempts + 1, phase: 'failed' };
      }
      if (isSettled(event.status)) {
        const unchanged =
          previousExpireDate.length > 0 && event.expireDate === previousExpireDate;
        return unchanged
          ? { attempts: state.attempts + 1, phase: 'pending' }
          : { attempts: state.attempts + 1, phase: 'confirmed' };
      }
      const attempts = state.attempts + 1;
      return attempts >= RENEW_MAX_POLLS
        ? { attempts, phase: 'pending' }
        : { attempts, phase: 'issuing' };
    }
    default:
      return state;
  }
}

/** Renew is offered only when no request is in flight or awaiting confirmation. */
export function canStartRenewal(phase: RenewPhase): boolean {
  return phase === 'idle' || phase === 'confirmed' || phase === 'failed';
}
