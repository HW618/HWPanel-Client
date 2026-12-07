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
  /** Website / database / directory / URL target, derived for the card. */
  target: string;
}

export interface CronRecord {
  id: number;
  taskId: string;
  startTime: string;
  status: string;
  message: string;
  /** Panel `interval` (milliseconds). */
  intervalMs: number;
  /** Panel `records`: result summary, usually empty. */
  result: string;
  /** Backup artefact path; empty for non-backup tasks. */
  targetPath: string;
}

export interface CronUrlItem {
  url: string;
  header: string;
}

/** Cronjob alert trigger mode (`dto.CronjobOperate.AlertTriggerMode`). */
export type CronAlertTriggerMode = 'failed' | 'success' | 'both';

/** One enabled channel from `POST /alert/config/info`; `config` is intentionally dropped. */
export interface CronAlertChannel {
  id: number;
  type: string;
  title: string;
}

/** Full object from `/cronjobs/load/info`; `raw` is replayed verbatim on update. */
export interface CronTaskDetail {
  id: number;
  name: string;
  type: string;
  spec: string;
  website: string;
  dbType: string;
  dbName: string;
  sourceDir: string;
  url: string;
  urlItems: CronUrlItem[];
  script: string;
  /** Shell only: `input` | `library` | `select`; client edits `input`. */
  scriptMode: string;
  executor: string;
  command: string;
  containerName: string;
  user: string;
  /** `cleanLog` only; the panel supports `website`. */
  scopes: string[];
  downloadAccountID: number;
  sourceAccountIDs: string;
  retainCopies: number;
  timeout: number;
  retryTimes: number;
  alertCount: number;
  alertTitle: string;
  /** Comma-separated alert config IDs; empty when alerts are off. */
  alertMethod: string;
  alertTriggerMode: CronAlertTriggerMode;
  raw: Record<string, unknown>;
}

export interface CronContainerOption {
  name: string;
  state: string;
}

export interface CronBackupTarget {
  id: number;
  name: string;
  type: string;
  backupPath: string;
}
