import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { fetchSshLoginLogs, logKeys } from '@/features/logs/api/logs';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import {
  fail2banKeys,
  fetchFail2banBase,
  fetchFail2banList,
  setFail2banList,
} from '../api/fail2ban';
import { isIpInList, mergeBlacklist } from '../batch';

/**
 * Fresh reads for the batch sheet. The blacklist is replaced wholesale, so it
 * must be re-read when the sheet opens and again immediately before writing.
 */
export function useFail2banBatch(serverId: string, visible: boolean, scanLimit: number) {
  const { session } = useServerSession(serverId);
  const ready = visible && session != null;

  const base = useQuery({
    enabled: ready,
    queryFn: () => {
      if (session == null) {
        throw new Error('session is not ready');
      }
      return fetchFail2banBase(session);
    },
    queryKey: fail2banKeys.base(serverId),
    refetchOnMount: 'always',
    retry: false,
    staleTime: 0,
  });

  const listsReady = ready && base.data?.isExist === true && base.data.isActive;
  const banned = useQuery({
    enabled: listsReady,
    queryFn: () => {
      if (session == null) {
        throw new Error('session is not ready');
      }
      return fetchFail2banList(session, 'banned');
    },
    queryKey: fail2banKeys.list(serverId, 'banned'),
    refetchOnMount: 'always',
    retry: false,
    staleTime: 0,
  });

  const ignore = useQuery({
    enabled: listsReady,
    queryFn: () => {
      if (session == null) {
        throw new Error('session is not ready');
      }
      return fetchFail2banList(session, 'ignore');
    },
    queryKey: fail2banKeys.list(serverId, 'ignore'),
    refetchOnMount: 'always',
    retry: false,
    staleTime: 0,
  });

  const failures = useQuery({
    enabled: ready,
    queryFn: () => {
      if (session == null) {
        throw new Error('session is not ready');
      }
      return fetchSshLoginLogs(session, { page: 1, pageSize: scanLimit, status: 'Failed' });
    },
    queryKey: logKeys.sshLogin(serverId, 1, scanLimit, 'Failed'),
    refetchOnMount: 'always',
    retry: false,
    staleTime: 0,
  });

  return { banned, base, failures, ignore };
}

export interface BatchWriteResult {
  ok: boolean;
  /** Written, but the read-back is missing part of the submitted list. */
  stale?: boolean;
  /** Newly added addresses (whitelisted / already-banned ones are skipped). */
  added?: number;
  skipped?: number;
  error?: unknown;
}

/**
 * One in-flight batch write. Re-reads both lists right before replacing the
 * blacklist so a concurrent change cannot be silently dropped.
 */
export function useFail2banBatchWrite(serverId: string) {
  const { session } = useServerSession(serverId);
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const running = useRef(false);

  const submit = useCallback(
    async (additions: readonly string[]): Promise<BatchWriteResult> => {
      if (session == null || running.current) {
        return { error: null, ok: false };
      }
      running.current = true;
      setPending(true);
      try {
        const [existing, whitelist] = await Promise.all([
          fetchFail2banList(session, 'banned'),
          fetchFail2banList(session, 'ignore'),
        ]);
        const requested = additions
          .map((value) => value.trim())
          .filter((value) => value.length > 0);
        const safe = requested.filter((ip) => !isIpInList(ip, whitelist));
        const added = safe.filter((ip) => !isIpInList(ip, existing)).length;
        const merged = mergeBlacklist(existing, safe);
        await setFail2banList(session, 'banned', merged);
        const fresh = await fetchFail2banList(session, 'banned');
        queryClient.setQueryData(fail2banKeys.list(serverId, 'banned'), fresh);
        const freshSet = new Set(fresh);
        return {
          added,
          ok: true,
          skipped: requested.length - added,
          stale: merged.some((ip) => !freshSet.has(ip)),
        };
      } catch (error) {
        return { error, ok: false };
      } finally {
        running.current = false;
        setPending(false);
      }
    },
    [queryClient, serverId, session],
  );

  return { pending, submit };
}
