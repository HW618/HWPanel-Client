import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { fetchSshStatus, operateSshService, sshKeys } from '../api/ssh';
import type { SshServiceOperation } from '../api/types';

export interface SshServiceResult {
  ok: boolean;
  /** Written, but the read-back does not show the requested state. */
  stale?: boolean;
  error?: unknown;
}

/**
 * One in-flight service operation. `start`/`stop` only changes sshd; the
 * panel's configuration endpoints stay out of this client.
 */
export function useSshService(serverId: string) {
  const { session } = useServerSession(serverId);
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const running = useRef(false);

  const operate = useCallback(
    async (operation: SshServiceOperation): Promise<SshServiceResult> => {
      if (session == null || running.current) {
        return { error: null, ok: false };
      }
      running.current = true;
      setPending(true);
      try {
        await operateSshService(session, operation);
        const status = await fetchSshStatus(session);
        queryClient.setQueryData(sshKeys.status(serverId), status);
        const expected = operation === 'start';
        return { ok: true, stale: status.isActive !== expected };
      } catch (error) {
        return { error, ok: false };
      } finally {
        running.current = false;
        setPending(false);
      }
    },
    [queryClient, serverId, session],
  );

  return { operate, pending };
}
