import { PanelRequestError } from '@/core/errors/PanelRequestError';

/**
 * Task log polling abstraction (contracts/api/app.md §4). Screens depend on
 * `TaskStream`, never on `setInterval` or the read endpoint directly.
 */

export type TaskStatus = 'running' | 'success' | 'failed';

export interface TaskReadResult {
  lines: string[];
  totalLines: number;
  taskStatus: string;
}

export type TaskReader = (taskId: string) => Promise<TaskReadResult>;

export type TaskStreamEvent =
  | { kind: 'log'; lines: string[] }
  | { kind: 'status'; status: TaskStatus }
  | { kind: 'error'; error: unknown; retrying: boolean };

export interface TaskStream {
  /** Returns an unsubscribe function; calling it aborts timers immediately. */
  subscribe(taskId: string, onEvent: (event: TaskStreamEvent) => void): () => void;
}

export const DEFAULT_TASK_POLL_MS = 3000;
export const DEFAULT_TASK_MAX_RETRIES = 3;

export interface TaskStreamOptions {
  intervalMs?: number;
  /** Consecutive retryable read failures allowed before pausing auto-polling. */
  maxRetries?: number;
  /** Initial absolute line offset already consumed (for resuming without duplicates). */
  initialOffset?: number;
  /** Called whenever the absolute read offset advances. */
  onOffsetChange?: (offset: number) => void;
}

export function normalizeTaskStatus(raw: string): TaskStatus {
  const value = raw.trim().toLowerCase();
  if (value === 'success' || value === 'succeeded') {
    return 'success';
  }
  if (value === 'failed' || value === 'fail' || value === 'error') {
    return 'failed';
  }
  return 'running';
}

export function isRetryableTaskReadError(error: unknown): boolean {
  if (error instanceof PanelRequestError) {
    return error.panelError.retryable;
  }
  return true;
}

export function createTaskStream(read: TaskReader, options: TaskStreamOptions = {}): TaskStream {
  const intervalMs = options.intervalMs ?? DEFAULT_TASK_POLL_MS;
  const maxRetries = Math.max(0, options.maxRetries ?? DEFAULT_TASK_MAX_RETRIES);
  const initialOffset = Math.max(0, options.initialOffset ?? 0);

  return {
    subscribe(taskId, onEvent) {
      let stopped = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let seenLines = initialOffset;
      let hasRead = initialOffset > 0;
      let consecutiveErrors = 0;

      const scheduleNext = () => {
        if (!stopped) {
          timer = setTimeout(() => {
            void pump();
          }, intervalMs);
        }
      };

      const pump = async () => {
        if (stopped) {
          return;
        }
        try {
          const result = await read(taskId);
          if (stopped) {
            return;
          }

          consecutiveErrors = 0;

          const totalLines = Math.max(result.totalLines, result.lines.length);
          let fresh: string[] = [];
          if (!hasRead) {
            fresh = result.lines;
            hasRead = true;
          } else if (totalLines > seenLines) {
            const newCount = totalLines - seenLines;
            fresh = result.lines.slice(Math.max(0, result.lines.length - newCount));
          }

          if (totalLines > seenLines) {
            seenLines = totalLines;
            options.onOffsetChange?.(seenLines);
          }

          if (fresh.length > 0) {
            onEvent({ kind: 'log', lines: fresh });
          }
          const status = normalizeTaskStatus(result.taskStatus);
          onEvent({ kind: 'status', status });
          if (status !== 'running') {
            return;
          }
        } catch (error) {
          if (stopped) {
            return;
          }
          consecutiveErrors += 1;
          const retrying = isRetryableTaskReadError(error) && consecutiveErrors <= maxRetries;
          onEvent({ error, kind: 'error', retrying });
          if (!retrying) {
            return;
          }
        }

        scheduleNext();
      };

      void pump();

      return () => {
        stopped = true;
        if (timer != null) {
          clearTimeout(timer);
        }
      };
    },
  };
}
