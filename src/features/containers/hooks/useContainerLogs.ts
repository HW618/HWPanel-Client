import type { PanelSession } from '@/core/auth/PanelSession';
import { useCallback, useEffect, useState } from 'react';

import { openContainerLogs } from '../api/containers';
import { appendLogLines } from '../logBuffer';

export interface ContainerLogsOptions {
  tail: number;
  follow: boolean;
  enabled: boolean;
}

/**
 * SSE log stream for one container. Reopens when the tail count or follow mode
 * changes; leaving the screen (or disabling) aborts the connection.
 */
export function useContainerLogs(
  session: PanelSession | null,
  name: string,
  options: ContainerLogsOptions,
) {
  const { tail, follow, enabled } = options;
  const [lines, setLines] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (session == null || !enabled || name.length === 0) {
      return;
    }
    const controller = new AbortController();
    let disposed = false;

    setError(false);
    setLines([]);

    void (async () => {
      try {
        const stream = await openContainerLogs(session, {
          follow,
          name,
          signal: controller.signal,
          tail,
        });
        for await (const chunk of stream) {
          if (disposed) {
            return;
          }
          setLines((previous) => appendLogLines(previous, [chunk]));
        }
      } catch {
        if (!disposed && !controller.signal.aborted) {
          setError(true);
        }
      }
    })();

    return () => {
      disposed = true;
      controller.abort();
    };
  }, [attempt, enabled, follow, name, session, tail]);

  const reload = useCallback(() => {
    setLines([]);
    setAttempt((value) => value + 1);
  }, []);

  return { error, lines, reload };
}
