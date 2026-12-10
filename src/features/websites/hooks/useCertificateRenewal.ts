import { useCallback, useEffect, useRef, useState } from 'react';

import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { fetchCertificate, renewCertificate } from '../api/websites';
import {
  INITIAL_RENEW_STATE,
  RENEW_POLL_MS,
  canStartRenewal,
  nextRenewState,
  type RenewState,
} from '../certificateRenewal';

/**
 * R3 renewal controller. `start` submits once; polling is always against the
 * same certificate id. When polling ends without a new expiry date the state
 * becomes `pending` and only a manual `refresh()` can move it.
 */
export function useCertificateRenewal(
  serverId: string,
  certificateId: number,
  previousExpireDate: string,
) {
  const { session } = useServerSession(serverId);
  const [state, setState] = useState<RenewState>(INITIAL_RENEW_STATE);
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const polling = useRef(false);

  const poll = useCallback(async () => {
    // A slow poll must finish before the next tick starts: concurrent requests
    // can resolve out of order and move a confirmed state back to issuing.
    if (session == null || certificateId <= 0 || polling.current) {
      return;
    }
    polling.current = true;
    try {
      const certificate = await fetchCertificate(session, certificateId);
      setState((current) =>
        nextRenewState(
          current,
          {
            expireDate: certificate.expireDate,
            status: certificate.status,
            type: 'poll',
          },
          previousExpireDate,
        ),
      );
    } catch (error) {
      const message =
        error instanceof PanelRequestError
          ? error.panelError.message
          : 'certificate refresh failed';
      setState((current) => nextRenewState(current, { message, type: 'error' }, previousExpireDate));
    } finally {
      polling.current = false;
    }
  }, [certificateId, previousExpireDate, session]);

  const start = useCallback(async () => {
    if (session == null || certificateId <= 0 || busy.current || !canStartRenewal(state.phase)) {
      return;
    }
    busy.current = true;
    setSubmitting(true);
    setState((current) => nextRenewState(current, { type: 'submit' }, previousExpireDate));
    try {
      await renewCertificate(session, certificateId);
      setState((current) => nextRenewState(current, { type: 'accepted' }, previousExpireDate));
    } catch (error) {
      const message =
        error instanceof PanelRequestError
          ? error.panelError.message
          : 'certificate renewal failed';
      setState((current) => nextRenewState(current, { message, type: 'error' }, previousExpireDate));
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }, [certificateId, previousExpireDate, session, state.phase]);

  useEffect(() => {
    if (state.phase !== 'issuing') {
      return;
    }
    const timer = setInterval(() => {
      void poll();
    }, RENEW_POLL_MS);
    return () => clearInterval(timer);
  }, [poll, state.phase]);

  return {
    canStart: canStartRenewal(state.phase) && !submitting,
    refresh: poll,
    start,
    state,
    submitting,
  };
}
