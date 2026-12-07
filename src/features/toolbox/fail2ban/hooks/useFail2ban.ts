import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import {
  fail2banKeys,
  fetchFail2banBase,
  fetchFail2banList,
  operateFail2banService,
  setFail2banList,
} from '../api/fail2ban';
import type { Fail2banListKind, Fail2banServiceOperation } from '../api/types';

export function useFail2ban(serverId: string, enabled: boolean) {
  const { session } = useServerSession(serverId);
  const queryClient = useQueryClient();
  const ready = enabled && session != null;

  const base = useQuery({
    enabled: ready,
    queryFn: () => {
      if (session == null) {
        throw new Error('session is not ready');
      }
      return fetchFail2banBase(session);
    },
    queryKey: fail2banKeys.base(serverId),
    retry: false,
    staleTime: 15_000,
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
    retry: false,
    staleTime: 15_000,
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
    retry: false,
    staleTime: 15_000,
  });

  // A stopped or missing service cannot serve lists; never keep showing the
  // previous read after the service state says they are unavailable.
  const listsUnavailable = base.data != null && (!base.data.isExist || !base.data.isActive);
  useEffect(() => {
    if (!listsUnavailable) {
      return;
    }
    queryClient.removeQueries({ queryKey: fail2banKeys.list(serverId, 'banned') });
    queryClient.removeQueries({ queryKey: fail2banKeys.list(serverId, 'ignore') });
  }, [listsUnavailable, queryClient, serverId]);

  return { banned, base, ignore };
}

export interface Fail2banWriteResult {
  ok: boolean;
  /** Written, but the read-back does not match the requested list. */
  stale?: boolean;
  error?: unknown;
  /** The fresh read made the requested change unnecessary or unsafe. */
  skipped?: 'duplicate' | 'missing' | 'other-list';
}

export type Fail2banListChange =
  { skip: 'duplicate' | 'missing' | 'other-list' } | { next: readonly string[] };

/**
 * One in-flight write at a time. Every list write replaces the whole panel
 * list, so `changeList` re-reads both lists immediately before writing and
 * applies the caller's change to the fresh values. A read failure aborts.
 */
export function useFail2banWrites(serverId: string) {
  const { session } = useServerSession(serverId);
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [pendingOperation, setPendingOperation] = useState<Fail2banServiceOperation | null>(null);
  const running = useRef(false);

  const run = useCallback(
    async (
      task: () => Promise<Fail2banWriteResult>,
      operation: Fail2banServiceOperation | null = null,
    ): Promise<Fail2banWriteResult> => {
      if (session == null || running.current) {
        return { error: null, ok: false };
      }
      running.current = true;
      setPending(true);
      setPendingOperation(operation);
      try {
        return await task();
      } catch (error) {
        return { error, ok: false };
      } finally {
        running.current = false;
        setPending(false);
        setPendingOperation(null);
      }
    },
    [session],
  );

  const changeList = useCallback(
    (
      kind: Fail2banListKind,
      change: (current: readonly string[], other: readonly string[]) => Fail2banListChange,
    ): Promise<Fail2banWriteResult> =>
      run(async () => {
        // Whole-list replacement: merge against a fresh read so a concurrent
        // change is preserved instead of being overwritten by a stale cache.
        const [current, other] = await Promise.all([
          fetchFail2banList(session!, kind),
          fetchFail2banList(session!, kind === 'banned' ? 'ignore' : 'banned'),
        ]);
        const outcome = change(current, other);
        if ('skip' in outcome) {
          return { error: null, ok: false, skipped: outcome.skip };
        }
        const next = [...outcome.next];
        await setFail2banList(session!, kind, next);
        const fresh = await fetchFail2banList(session!, kind);
        queryClient.setQueryData(fail2banKeys.list(serverId, kind), fresh);
        const expected = [...new Set(next.map((ip) => ip.trim()).filter((ip) => ip.length > 0))];
        const stale =
          expected.length !== fresh.length || expected.some((ip) => !fresh.includes(ip));
        return { ok: true, stale };
      }),
    [queryClient, run, serverId, session],
  );

  const operate = useCallback(
    (operation: Fail2banServiceOperation): Promise<Fail2banWriteResult> =>
      run(async () => {
        await operateFail2banService(session!, operation);
        const base = await fetchFail2banBase(session!);
        queryClient.setQueryData(fail2banKeys.base(serverId), base);
        // A stopped service cannot answer `search`; drop cached lists so a
        // restart always starts from a fresh read rather than stale rows.
        if (operation === 'stop' && !base.isActive) {
          queryClient.removeQueries({ queryKey: fail2banKeys.list(serverId, 'banned') });
          queryClient.removeQueries({ queryKey: fail2banKeys.list(serverId, 'ignore') });
        }
        const stale =
          operation === 'enable' || operation === 'disable'
            ? base.isEnable !== (operation === 'enable')
            : base.isActive !== (operation !== 'stop');
        return { ok: true, stale };
      }, operation),
    [queryClient, run, serverId, session],
  );

  return { changeList, operate, pending, pendingOperation };
}
