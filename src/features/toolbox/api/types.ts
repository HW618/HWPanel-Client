/** Toolbox cleanup (contracts/api/toolbox.md). */

export interface CleanTree {
  id: string;
  label: string;
  type: string;
  name: string;
  /** Bytes. */
  size: number;
  isCheck: boolean;
  isRecommend: boolean;
  canDelete: boolean;
  children: CleanTree[] | null;
}

export interface CleanData {
  systemClean: CleanTree[] | null;
  backupClean: CleanTree[] | null;
  uploadClean: CleanTree[] | null;
  downloadClean: CleanTree[] | null;
  systemLogClean: CleanTree[] | null;
  containerClean: CleanTree[] | null;
}

export type CleanGroup = 'system' | 'panelFiles' | 'backups' | 'logs' | 'docker' | 'files';

export interface CleanItem {
  /** Stable across scans: `type|name`. */
  key: string;
  type: string;
  treeType: string;
  name: string;
  label: string;
  size: number;
  group: CleanGroup;
}

export interface CleanCategory {
  group: CleanGroup;
  items: CleanItem[];
  size: number;
}

export interface ToolboxScan {
  cleanable: CleanCategory[];
  locked: CleanCategory[];
  cleanableItems: CleanItem[];
  cleanableSize: number;
  lockedSize: number;
}

export interface CleanRunResult {
  expectedBytes: number;
  freedBytes: number;
  skipped: CleanItem[];
  changed: CleanItem[];
  remainingBytes: number;
  remainingCount: number;
  sentCount: number;
}

export interface CleanRequestItem {
  name: string;
  size: number;
  treeType: string;
}
