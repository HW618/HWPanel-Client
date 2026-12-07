// i18n-allow-cjk-file -- asserts a panel message is preserved verbatim.
import {
  INITIAL_RENEW_STATE,
  RENEW_MAX_POLLS,
  canStartRenewal,
  nextRenewState,
  type RenewState,
} from '../certificateRenewal';

const OLD = '2026-12-12T00:00:00Z';
const NEW = '2027-03-12T00:00:00Z';

function accepted(): RenewState {
  return nextRenewState(INITIAL_RENEW_STATE, { type: 'submit' }, OLD);
}

describe('certificate renewal state machine', () => {
  it('never jumps from submitted straight to confirmed', () => {
    let state = accepted();
    expect(state.phase).toBe('accepted');
    expect(canStartRenewal(state.phase)).toBe(false);

    state = nextRenewState(state, { type: 'accepted' }, OLD);
    expect(state.phase).toBe('issuing');
    expect(canStartRenewal(state.phase)).toBe(false);

    state = nextRenewState(state, { expireDate: NEW, status: 'ready', type: 'poll' }, OLD);
    expect(state.phase).toBe('confirmed');
    expect(canStartRenewal(state.phase)).toBe(true);
  });

  it('stays issuing while the certificate is not ready', () => {
    const state = nextRenewState(
      nextRenewState(accepted(), { type: 'accepted' }, OLD),
      { expireDate: OLD, status: 'applying', type: 'poll' },
      OLD,
    );
    expect(state.phase).toBe('issuing');
    expect(state.attempts).toBe(1);
  });

  it('keeps a ready certificate with an unchanged expiry pending, not confirmed', () => {
    const state = nextRenewState(
      accepted(),
      { expireDate: OLD, status: 'ready', type: 'poll' },
      OLD,
    );
    expect(state.phase).toBe('pending');
  });

  it('turns a timeout into result-pending and allows only a manual re-query', () => {
    let state = nextRenewState(accepted(), { type: 'timeout' }, OLD);
    expect(state.phase).toBe('pending');
    expect(canStartRenewal(state.phase)).toBe(false);

    state = nextRenewState(state, { expireDate: NEW, status: 'ready', type: 'poll' }, OLD);
    expect(state.phase).toBe('confirmed');
  });

  it('stops polling after the attempt budget and reports pending', () => {
    let state = nextRenewState(accepted(), { type: 'accepted' }, OLD);
    for (let index = 0; index < RENEW_MAX_POLLS; index += 1) {
      state = nextRenewState(state, { expireDate: OLD, status: 'applying', type: 'poll' }, OLD);
    }
    expect(state.phase).toBe('pending');
    expect(state.attempts).toBeGreaterThanOrEqual(RENEW_MAX_POLLS);
  });

  it('maps panel failure to failed without confirming', () => {
    const state = nextRenewState(
      accepted(),
      { expireDate: OLD, status: 'error', type: 'poll' },
      OLD,
    );
    expect(state.phase).toBe('failed');
    expect(canStartRenewal(state.phase)).toBe(true);
  });

  it('does not resubmit while a request is in flight', () => {
    const issuing = nextRenewState(accepted(), { type: 'accepted' }, OLD);
    expect(nextRenewState(issuing, { type: 'submit' }, OLD)).toBe(issuing);
  });

  it('keeps the panel error message on transport failure', () => {
    const state = nextRenewState(accepted(), { message: '超时', type: 'error' }, OLD);
    expect(state.phase).toBe('failed');
    expect(state.error).toBe('超时');
  });
});
