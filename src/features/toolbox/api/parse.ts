import type { CleanData, CleanTree } from './types';

type UnknownRecord = Record<string, unknown>;

function recordOf(value: unknown): UnknownRecord {
  return typeof value === 'object' && value !== null ? (value as UnknownRecord) : {};
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function numOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function boolOf(value: unknown): boolean {
  return value === true;
}

function treeOf(value: unknown): CleanTree | null {
  const node = recordOf(value);
  const type = textOf(node.type);
  if (type.length === 0) {
    return null;
  }
  const children = Array.isArray(node.children)
    ? node.children.map(treeOf).filter((child): child is CleanTree => child != null)
    : null;
  return {
    canDelete: boolOf(node.canDelete),
    children,
    id: textOf(node.id),
    isCheck: boolOf(node.isCheck),
    isRecommend: boolOf(node.isRecommend),
    label: textOf(node.label),
    name: textOf(node.name),
    size: numOf(node.size),
    type,
  };
}

function listOf(value: unknown): CleanTree[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  return value.map(treeOf).filter((item): item is CleanTree => item != null);
}

export function parseCleanData(payload: unknown): CleanData {
  const data = recordOf(payload);
  return {
    backupClean: listOf(data.backupClean),
    containerClean: listOf(data.containerClean),
    downloadClean: listOf(data.downloadClean),
    systemClean: listOf(data.systemClean),
    systemLogClean: listOf(data.systemLogClean),
    uploadClean: listOf(data.uploadClean),
  };
}
