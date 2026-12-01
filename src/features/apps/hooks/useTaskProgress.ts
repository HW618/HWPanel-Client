import { useCallback, useEffect, useRef, useState } from 'react';

import type { PanelSession } from '@/core/auth/PanelSession';
import { appendLogLines } from '@/core/logging/logBuffer';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { createSessionTaskReader } from '../api/tasks';
import { createTaskStream, type TaskStatus } from '../taskStream';

/**
 * Polls one install/upgrade task while the screen is mounted. Unmounting
 * cancels the timer; remounting performs a fresh read (task may have ended).
 * Logs are kept in the shared bounded ring buffer while preserving the
 * absolute read line offset across polls and manual retries.
 */
export function useTaskProgress(serverId: string, taskId: string) {
  const { session, sessionQuery } = useServerSession(serverId);
  const [lines, setLines] = useState<string[]>([]);
  const [status, setStatus] = useState<TaskStatus>('running');
  const [readError, setReadError] = useState<unknown>(null);
  const [retrying, setRetrying] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const offsetRef = useRef(0);
  const targetRef = useRef<{ session: PanelSession | null; taskId: string }>({
    session: null,
    taskId: '',
  });

  useEffect(() => {
    if (session == null || taskId.length === 0) {
      return;
    }
    const sameTarget = targetRef.current.session === session && targetRef.current.taskId === taskId;
    if (!sameTarget) {
      targetRef.current = { session, taskId };
      offsetRef.current = 0;
      setLines([]);
      setStatus('running');
    }
    setReadError(null);
    setRetrying(false);

    const stream = createTaskStream(createSessionTaskReader(session), {
      initialOffset: offsetRef.current,
      onOffsetChange: (offset) => {
        offsetRef.current = offset;
      },
    });
    return stream.subscribe(taskId, (event) => {
      if (event.kind === 'log') {
        setLines((previous) => appendLogLines(previous, event.lines));
      } else if (event.kind === 'status') {
        setReadError(null);
        setRetrying(false);
        setStatus(event.status);
      } else {
        setReadError(event.error);
        setRetrying(event.retrying);
      }
    });
  }, [attempt, session, taskId]);

  const retry = useCallback(() => {
    if (status !== 'running') {
      return;
    }
    setAttempt((value) => value + 1);
  }, [status]);

  return { lines, readError, retry, retrying, session, sessionQuery, status };
}
