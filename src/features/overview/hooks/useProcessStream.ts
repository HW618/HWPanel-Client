import type { PanelSession } from '@/core/auth/PanelSession';
import { useCallback, useEffect, useState } from 'react';

import { openProcessStream, type ProcessInfo } from '../api/processStream';

/**
 * Live process list over `/process/ws`. The socket opens on entry and closes on
 * leave; a dropped stream surfaces an inline error instead of blocking the tab.
 */
export function useProcessStream(session: PanelSession | null, enabled: boolean) {
  const [rows, setRows] = useState<ProcessInfo[]>([]);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (session == null || !enabled) {
      return;
    }
    let disposed = false;
    let close: (() => Promise<void>) | null = null;

    setError(false);
    openProcessStream(session, {
      onClose: () => {
        if (!disposed) {
          setError(true);
        }
      },
      onRows: (next) => {
        if (!disposed) {
          setRows(next);
        }
      },
    })
      .then((closer) => {
        if (disposed) {
          void closer();
        } else {
          close = closer;
        }
      })
      .catch(() => {
        if (!disposed) {
          setError(true);
        }
      });

    return () => {
      disposed = true;
      setRows([]);
      if (close != null) {
        void close();
      }
    };
  }, [attempt, enabled, session]);

  const reload = useCallback(() => {
    setRows([]);
    setAttempt((value) => value + 1);
  }, []);

  return { error, reload, rows };
}
