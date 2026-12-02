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

export type CronType =
  | 'shell'
  | 'app'
  | 'website'
  | 'database'
  | 'directory'
  | 'log'
  | 'curl'
  | 'cutWebsiteLog'
  | 'clean'
  | 'snapshot'
  | 'ntp'
  | 'syncIpGroup'
  | 'cleanLog';

export type CronAlertTrigger = 'failed' | 'success' | 'both';

export interface CronTaskDetail {
  id: number;
  name: string;
  type: CronType;
  specCustom: boolean;
  spec: string;
  user: string;
  executor: string;
  scriptMode: 'input' | 'path';
  script: string;
  command: string;
  containerName: string;
  scriptID: number;
  appID: string;
  website: string;
  dbType: string;
  dbName: string;
  urlItems: { url: string; header: string }[];
  isDir: boolean;
  sourceDir: string;
  retainCopies: number;
  retryTimes: number;
  timeout: number;
  ignoreErr: boolean;
  sourceAccountIDs: string;
  downloadAccountID: number;
  snapshotIgnoreAppIDs: number[];
  snapshotWithImage: boolean;
  scopes: string[];
  alertCount: number;
  alertTitle: string;
  alertMethods: string[];
  alertTriggerMode: CronAlertTrigger;
}

export interface CronTaskDraft {
  id?: number;
  name: string;
  type: CronType;
  spec: string;
  user: string;
  executor: string;
  scriptMode: 'input' | 'path';
  script: string;
  command: string;
  containerName: string;
  scriptID: number;
  appID: string;
  website: string;
  dbType: string;
  dbName: string;
  urlItems: { url: string; header: string }[];
  isDir: boolean;
  sourceDir: string;
  retainCopies: number;
  retryTimes: number;
  timeout: number;
  ignoreErr: boolean;
  sourceAccountIDs: string;
  downloadAccountID: number;
  snapshotIgnoreAppIDs: number[];
  snapshotWithImage: boolean;
  scopes: string[];
  alertCount: number;
  alertTitle: string;
  alertMethods: string[];
  alertTriggerMode: CronAlertTrigger;
}

export interface CronAlertChannel {
  id: number;
  name: string;
  type: string;
}

export interface CronBackupOption {
  id: number;
  name: string;
  type: string;
}

export interface CronEntityOption {
  id: string;
  label: string;
  meta: string;
}
