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
  { kind: 'log'; lines: string[] } | { kind: 'status'; status: TaskStatus };

export interface TaskStream {
  /** Returns an unsubscribe function; calling it aborts timers immediately. */
  subscribe(taskId: string, onEvent: (event: TaskStreamEvent) => void): () => void;
}

export interface TaskStreamOptions {
  intervalMs?: number;
}

export function normalizeTaskStatus(raw: string): TaskStatus {
  const value = raw.toLowerCase();
  if (value === 'executing' || value === 'running') {
    return 'running';
  }
  return value === 'success' ? 'success' : 'failed';
}

export function createTaskStream(read: TaskReader, options: TaskStreamOptions = {}): TaskStream {
  const intervalMs = options.intervalMs ?? 3000;

  return {
    subscribe(taskId, onEvent) {
      let stopped = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let seenLines = 0;
      let first = true;

      const pump = async () => {
        if (stopped) {
          return;
        }
        try {
          const result = await read(taskId);
          if (stopped) {
            return;
          }

          let fresh: string[] = [];
          if (first) {
            fresh = result.lines;
            first = false;
          } else if (result.totalLines > seenLines) {
            const newCount = result.totalLines - seenLines;
            fresh = result.lines.slice(Math.max(0, result.lines.length - newCount));
          }
          seenLines = result.totalLines;

          if (fresh.length > 0) {
            onEvent({ kind: 'log', lines: fresh });
          }
          const status = normalizeTaskStatus(result.taskStatus);
          onEvent({ kind: 'status', status });
          if (status !== 'running') {
            return;
          }
        } catch {
          // Network hiccups keep the task page alive; the UI shows the error
          // state only if the task remains unreachable after a retry.
        }

        if (!stopped) {
          timer = setTimeout(() => {
            void pump();
          }, intervalMs);
        }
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
