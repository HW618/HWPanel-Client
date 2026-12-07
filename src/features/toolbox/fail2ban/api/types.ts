/** Fail2ban status and IP lists (contracts/api/fail2ban.md). */

export type Fail2banListKind = 'banned' | 'ignore';

export interface Fail2banBase {
  isEnable: boolean;
  isActive: boolean;
  isExist: boolean;
  version: string;
  /** Port the sshd jail watches. */
  port: number;
  maxRetry: number;
  banTime: string;
  findTime: string;
  banAction: string;
  logPath: string;
}

export interface Fail2banLists {
  banned: string[];
  ignore: string[];
}

export type Fail2banServiceOperation = 'start' | 'stop' | 'restart' | 'enable' | 'disable';
