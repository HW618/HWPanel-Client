import type { PanelSession } from '@/core/auth/PanelSession';
import { useCallback, useEffect, useState } from 'react';

import { openComposeLogs } from '../api/compose';
import { appendLogLines } from '../logBuffer';

export interface ComposeLogsOptions {
  tail: number;
  follow: boolean;
  enabled: boolean;
}

/** SSE log stream for one compose project (same endpoint keyed by `compose=`). */
export function useComposeLogs(
  session: PanelSession | null,
  path: string,
  options: ComposeLogsOptions,
) {
  const { tail, follow, enabled } = options;
  const [lines, setLines] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (session == null || !enabled || path.length === 0) {
      return;
    }
    const controller = new AbortController();
    let disposed = false;

    setError(false);
    setLines([]);

    void (async () => {
      try {
        const stream = await openComposeLogs(session, {
          follow,
          path,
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
  }, [attempt, enabled, follow, path, session, tail]);

  const reload = useCallback(() => {
    setLines([]);
    setAttempt((value) => value + 1);
  }, []);

  return { error, lines, reload };
}
