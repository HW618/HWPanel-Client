/**
 * Panel cleanup scan → safe, default-unselected items (contracts/api/toolbox.md).
 *
 * The panel marks some audit logs / backup temp dirs as deletable; the product
 * rules do not. Only panel temporary leftovers are allowed through.
 */

import type {
  CleanCategory,
  CleanData,
  CleanGroup,
  CleanItem,
  CleanRequestItem,
  CleanRunResult,
  CleanTree,
  ToolboxScan,
} from './api/types';

/** Cleaning these paths only removes panel upgrade/rollback leftovers. */
export const ALLOWED_CLEAN_TYPES: ReadonlySet<string> = new Set([
  'agent',
  'rollback_app',
  'rollback_community_restore',
  'rollback_database',
  'rollback_website',
  'upgrade',
]);

function leavesOf(nodes: readonly CleanTree[]): CleanTree[] {
  const leaves: CleanTree[] = [];
  for (const node of nodes) {
    if (node.children != null && node.children.length > 0) {
      leaves.push(...leavesOf(node.children));
    } else {
      leaves.push(node);
    }
  }
  return leaves;
}

export function cleanItemKey(type: string, name: string): string {
  return `${type}|${name}`;
}

function itemOf(node: CleanTree, group: CleanGroup): CleanItem {
  return {
    group,
    key: cleanItemKey(node.type, node.name),
    label: node.label.length > 0 ? node.label : node.name,
    name: node.name,
    size: node.size,
    treeType: node.type,
    type: node.type,
  };
}

function categoryOf(group: CleanGroup, items: CleanItem[]): CleanCategory {
  return {
    group,
    items: [...items].sort((a, b) => b.size - a.size),
    size: items.reduce((sum, item) => sum + item.size, 0),
  };
}

function lockedItems(group: CleanGroup, nodes: readonly CleanTree[] | null): CleanItem[] {
  return (nodes ?? [])
    .filter((node) => node.size > 0)
    .map((node) => ({
      group,
      key: `locked|${group}|${node.type}|${node.label}|${node.name}`,
      label: node.label.length > 0 ? node.label : node.name,
      name: node.name,
      size: node.size,
      treeType: node.type,
      type: node.type,
    }));
}

export function normalizeScan(data: CleanData): ToolboxScan {
  const system = data.systemClean ?? [];
  const compact: CleanTree[] = [];
  const lockedSystem: CleanTree[] = [];

  for (const node of system) {
    const allowedLeaves = leavesOf([node]).filter(
      (leaf) => ALLOWED_CLEAN_TYPES.has(leaf.type) && leaf.canDelete && leaf.size > 0,
    );
    if (allowedLeaves.length === 0) {
      lockedSystem.push(node);
      continue;
    }
    compact.push(...allowedLeaves);
  }

  const byKey = new Map<string, CleanItem>();
  for (const node of compact) {
    const item = itemOf(node, 'system');
    if (!byKey.has(item.key)) {
      byKey.set(item.key, item);
    }
  }
  const cleanableItems = [...byKey.values()];
  const cleanable: CleanCategory[] =
    cleanableItems.length > 0 ? [categoryOf('system', cleanableItems)] : [];

  const locked: CleanCategory[] = [
    categoryOf('panelFiles', lockedItems('panelFiles', lockedSystem)),
    categoryOf('backups', lockedItems('backups', data.backupClean)),
    categoryOf('logs', lockedItems('logs', data.systemLogClean)),
    categoryOf('docker', lockedItems('docker', data.containerClean)),
    categoryOf(
      'files',
      lockedItems('files', [...(data.uploadClean ?? []), ...(data.downloadClean ?? [])]),
    ),
  ].filter((category) => category.items.length > 0);

  return {
    cleanable,
    cleanableItems,
    cleanableSize: cleanableItems.reduce((sum, item) => sum + item.size, 0),
    locked,
    lockedSize: locked.reduce((sum, category) => sum + category.size, 0),
  };
}

export interface RevalidatedSelection {
  sent: CleanItem[];
  changed: CleanItem[];
}

/**
 * Match the previous scan's selection against a fresh scan. An item that
 * changed size, type or name is never sent (`/toolbox/clean` deletes by name).
 */
export function revalidateSelection(
  previous: ToolboxScan,
  current: ToolboxScan,
  selectedKeys: readonly string[],
): RevalidatedSelection {
  const selected = new Set(selectedKeys);
  const currentByKey = new Map(current.cleanableItems.map((item) => [item.key, item]));
  const sent: CleanItem[] = [];
  const changed: CleanItem[] = [];
  for (const item of previous.cleanableItems) {
    if (!selected.has(item.key)) {
      continue;
    }
    const now = currentByKey.get(item.key);
    if (now != null && now.size === item.size) {
      sent.push(item);
    } else {
      changed.push(item);
    }
  }
  return { changed, sent };
}

export function measureClean(
  sent: readonly CleanItem[],
  after: ToolboxScan,
): CleanRunResult {
  const afterByKey = new Map(after.cleanableItems.map((item) => [item.key, item]));
  let freed = 0;
  const skipped: CleanItem[] = [];
  for (const item of sent) {
    const remaining = afterByKey.get(item.key)?.size ?? 0;
    if (remaining > 0) {
      skipped.push(item);
    }
    freed += Math.max(0, item.size - remaining);
  }
  return {
    changed: [],
    expectedBytes: sent.reduce((sum, item) => sum + item.size, 0),
    freedBytes: freed,
    remainingBytes: after.cleanableSize,
    remainingCount: after.cleanableItems.length,
    sentCount: sent.length,
    skipped,
  };
}

/** Only whitelisted, named items can reach `/toolbox/clean`. */
export function buildCleanRequest(items: readonly CleanItem[]): CleanRequestItem[] {
  const seen = new Set<string>();
  const request: CleanRequestItem[] = [];
  for (const item of items) {
    if (
      !ALLOWED_CLEAN_TYPES.has(item.type) ||
      item.name.trim().length === 0 ||
      item.size <= 0 ||
      item.treeType !== item.type
    ) {
      continue;
    }
    const key = cleanItemKey(item.type, item.name);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    request.push({ name: item.name, size: item.size, treeType: item.type });
  }
  return request;
}
