import { useEffect, useState } from 'react';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { createSessionTaskReader } from '../api/tasks';
import { createTaskStream, type TaskStatus } from '../taskStream';

/**
 * Polls one install/upgrade task while the screen is mounted. Unmounting
 * cancels the timer; remounting performs a fresh read (task may have ended).
 */
export function useTaskProgress(serverId: string, taskId: string) {
  const { session, sessionQuery } = useServerSession(serverId);
  const [lines, setLines] = useState<string[]>([]);
  const [status, setStatus] = useState<TaskStatus>('running');

  useEffect(() => {
    if (session == null || taskId.length === 0) {
      return;
    }
    setLines([]);
    setStatus('running');

    const stream = createTaskStream(createSessionTaskReader(session));
    return stream.subscribe(taskId, (event) => {
      if (event.kind === 'log') {
        setLines((previous) => [...previous, ...event.lines]);
      } else {
        setStatus(event.status);
      }
    });
  }, [session, taskId]);

  return { lines, session, sessionQuery, status };
}
