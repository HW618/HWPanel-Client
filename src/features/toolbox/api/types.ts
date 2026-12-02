/** 1Panel v2.5.1 toolbox, SSH, and Fail2ban contracts. */

export type CleanCategory =
  | 'systemClean'
  | 'backupClean'
  | 'containerClean'
  | 'uploadClean'
  | 'downloadClean'
  | 'systemLogClean';

export interface CleanNode {
  id: string;
  label: string;
  name: string;
  type: string;
  size: number;
  isCheck: boolean;
  isRecommend: boolean;
  canDelete: boolean;
  children: CleanNode[];
}

export type CleanData = Record<CleanCategory, CleanNode[]>;

export interface CleanSubmitItem {
  treeType: string;
  name: string;
  size: number;
}

export interface SshInfo {
  autoStart: boolean;
  isExist: boolean;
  isActive: boolean;
  message: string;
  port: string;
  listenAddress: string;
  passwordAuthentication: string;
  pubkeyAuthentication: string;
  permitRootLogin: string;
  useDNS: string;
  currentUser: string;
}

export type SshLogStatus = 'All' | 'Success' | 'Failed';

export interface SshLog {
  id: string;
  date: string;
  area: string;
  user: string;
  authMode: string;
  address: string;
  port: string;
  status: string;
  message: string;
}

export interface Fail2banBase {
  isEnable: boolean;
  isActive: boolean;
  isExist: boolean;
  version: string;
  port: number;
  maxRetry: number;
  banTime: string;
  findTime: string;
  banAction: string;
  logPath: string;
}

export type Fail2banList = 'banned' | 'ignore';

/** Official `/toolbox/fail2ban/operate` operations (v2.5.1). */
export type Fail2banOperation = 'start' | 'stop' | 'restart' | 'enable' | 'disable';

/** Official `/toolbox/fail2ban/update` keys. */
export type Fail2banConfigKey = 'maxretry' | 'bantime' | 'findtime';
