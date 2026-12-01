/** Scheduled jobs (contracts/api/cron.md). */

export interface CronTask {
  id: number;
  name: string;
  type: string;
  spec: string;
  /** Raw panel status: `Enable` | `Disable` | `Pending`. */
  status: string;
  enabled: boolean;
  /** A record is currently queued or executing. */
  running: boolean;
  lastRecordStatus: string;
  /** Empty when the task never ran (panel sends `-`). */
  lastRecordTime: string;
}

export interface CronRecord {
  id: number;
  taskId: string;
  startTime: string;
  status: string;
  message: string;
  /** Panel `interval` (milliseconds). */
  intervalMs: number;
}
