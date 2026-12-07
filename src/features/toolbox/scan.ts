/**
 * Panel cleanup scan → safe, default-unselected items (contracts/api/toolbox.md).
 *
 * The panel marks parent nodes as non-deletable and exposes deletable leaves.
 * All deletable leaves are shown and selectable, but nothing is preselected:
 * Docker resources and unregistered backups can be unrecoverable, so the user
 * must opt in item by item and confirm again on the preview screen.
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

const DOCKER_TYPES: ReadonlySet<string> = new Set([
  'images',
  'containers',
  'volumes',
  'build_cache',
]);

/** These handlers ignore `name` and delete a whole class of resources. */
const EMPTY_NAME_TYPES: ReadonlySet<string> = new Set([...DOCKER_TYPES, 'tmp_backup']);

const CAUTION_TYPES: ReadonlySet<string> = new Set(['volumes', 'unknown_backup', 'tmp_backup']);

const GROUP_ORDER: readonly CleanGroup[] = [
  'system',
  'panelFiles',
  'backups',
  'logs',
  'docker',
  'files',
];

/** Maps a panel `treeType` to the UI group; `null` means unsupported. */
export function cleanGroupOf(type: string): CleanGroup | null {
  switch (type) {
    case 'upgrade':
    case 'agent':
    case 'rollback_app':
    case 'rollback_database':
    case 'rollback_website':
    case 'rollback_community_restore':
      return 'system';
    case '1panel_original':
      return 'panelFiles';
    case 'tmp_backup':
    case 'unknown_backup':
      return 'backups';
    case 'system_log':
    case 'task_log':
    case 'website_log':
      return 'logs';
    case 'images':
    case 'containers':
    case 'volumes':
    case 'build_cache':
      return 'docker';
    case 'upload':
    case 'upload_app':
    case 'upload_database':
    case 'upload_website':
    case 'download':
    case 'download_app':
    case 'download_database':
    case 'download_website':
    case 'app_tmp_download_version':
      return 'files';
    default:
      return null;
  }
}

export function isWholeClassCleanType(type: string): boolean {
  return DOCKER_TYPES.has(type);
}

/** Docker volumes, unregistered backups and the backup tmp dir are irreversible. */
export function cleanItemNeedsCaution(type: string): boolean {
  return CAUTION_TYPES.has(type);
}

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

function lockedItemOf(node: CleanTree, group: CleanGroup): CleanItem {
  return {
    group,
    key: `locked|${group}|${node.type}|${node.label}|${node.name}`,
    label: node.label.length > 0 ? node.label : node.name,
    name: node.name,
    size: node.size,
    treeType: node.type,
    type: node.type,
  };
}

function addUnique(target: Map<string, CleanItem>, item: CleanItem): void {
  if (!target.has(item.key)) {
    target.set(item.key, item);
  }
}

function categoriesInOrder(items: Map<CleanGroup, CleanItem[]>): CleanCategory[] {
  return GROUP_ORDER.flatMap((group) => {
    const groupItems = items.get(group);
    return groupItems == null || groupItems.length === 0 ? [] : [categoryOf(group, groupItems)];
  });
}

export function normalizeScan(data: CleanData): ToolboxScan {
  const trees: (CleanTree[] | null)[] = [
    data.systemClean,
    data.backupClean,
    data.uploadClean,
    data.downloadClean,
    data.systemLogClean,
    data.containerClean,
  ];

  const selectable = new Map<CleanGroup, Map<string, CleanItem>>();
  const locked = new Map<CleanGroup, Map<string, CleanItem>>();

  for (const tree of trees) {
    for (const leaf of leavesOf(tree ?? [])) {
      if (leaf.size <= 0) {
        continue;
      }
      const group = cleanGroupOf(leaf.type);
      if (group != null && leaf.canDelete) {
        const bucket = selectable.get(group) ?? new Map<string, CleanItem>();
        addUnique(bucket, itemOf(leaf, group));
        selectable.set(group, bucket);
        continue;
      }
      // Unknown types and non-deletable leaves stay visible but are never sent.
      const fallback: CleanGroup = group ?? 'files';
      const bucket = locked.get(fallback) ?? new Map<string, CleanItem>();
      addUnique(bucket, lockedItemOf(leaf, fallback));
      locked.set(fallback, bucket);
    }
  }

  const cleanable = categoriesInOrder(
    new Map(
      [...selectable.entries()].map(([group, items]) => [group, [...items.values()]]),
    ),
  );
  // A group with selectable items is not repeated in the locked list.
  const lockedCategories = categoriesInOrder(
    new Map(
      [...locked.entries()]
        .filter(([group]) => !selectable.has(group))
        .map(([group, items]) => [group, [...items.values()]]),
    ),
  );

  const cleanableItems = cleanable.flatMap((category) => category.items);
  const lockedItems = lockedCategories.flatMap((category) => category.items);

  return {
    cleanable,
    cleanableItems,
    cleanableSize: cleanableItems.reduce((sum, item) => sum + item.size, 0),
    locked: lockedCategories,
    lockedSize: lockedItems.reduce((sum, item) => sum + item.size, 0),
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

/** Only supported, revalidated items can reach `/toolbox/clean`. */
export function buildCleanRequest(items: readonly CleanItem[]): CleanRequestItem[] {
  const seen = new Set<string>();
  const request: CleanRequestItem[] = [];
  for (const item of items) {
    const nameRequired = !EMPTY_NAME_TYPES.has(item.type);
    if (
      cleanGroupOf(item.type) == null ||
      item.size <= 0 ||
      item.treeType !== item.type ||
      (nameRequired && item.name.trim().length === 0)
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
