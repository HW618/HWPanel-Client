import type { CleanData, CleanItem, CleanTree } from '../api/types';
import {
  ALLOWED_CLEAN_TYPES,
  buildCleanRequest,
  cleanItemKey,
  measureClean,
  normalizeScan,
  revalidateSelection,
} from '../scan';

function node(overrides: Partial<CleanTree> = {}): CleanTree {
  return {
    canDelete: true,
    children: null,
    id: '1',
    isCheck: true,
    isRecommend: false,
    label: 'upgrade package',
    name: 'panel-v2.5.1.tar.gz',
    size: 1024,
    type: 'upgrade',
    ...overrides,
  };
}

function data(overrides: Partial<CleanData> = {}): CleanData {
  return {
    backupClean: null,
    containerClean: null,
    downloadClean: null,
    systemClean: null,
    systemLogClean: null,
    uploadClean: null,
    ...overrides,
  };
}

describe('normalizeScan', () => {
  it('passes only whitelisted deletable system leaves through', () => {
    const scan = normalizeScan(
      data({
        systemClean: [
          node({ name: 'a', size: 2048 }),
          node({ canDelete: false, name: 'b' }),
          node({ name: 'c', size: 0 }),
          node({ name: 'd', type: '1panel_original' }),
          node({ name: 'e', type: 'agent' }),
        ],
      }),
    );

    expect(scan.cleanableItems.map((item) => item.name)).toEqual(['a', 'e']);
    expect(scan.cleanableSize).toBe(3072);
    expect(scan.cleanable.map((category) => category.group)).toEqual(['system']);
    // Everything rejected above is still shown as locked.
    expect(scan.locked.map((category) => category.group)).toEqual(['panelFiles']);
    expect(scan.locked[0]?.items).toHaveLength(2);
  });

  it('recurses into children and ignores panel suggestions', () => {
    const scan = normalizeScan(
      data({
        systemClean: [
          node({
            children: [
              node({ isCheck: false, label: 'agent pkg', name: 'agent.tar.gz', size: 300 }),
              node({ label: 'root child only', name: 'nested' }),
            ],
            name: 'group',
            size: 0,
            type: 'group',
          }),
        ],
      }),
    );

    expect(scan.cleanableItems.map((item) => item.key)).toEqual([
      cleanItemKey('upgrade', 'agent.tar.gz'),
      cleanItemKey('upgrade', 'nested'),
    ]);
    // Panel's isCheck is ignored; the product always starts unselected.
    expect(scan.cleanableItems.every((item) => item.size > 0)).toBe(true);
  });

  it('locks every non-system category and keeps its size', () => {
    const scan = normalizeScan(
      data({
        backupClean: [node({ name: 'backup', size: 100, type: 'backup' })],
        containerClean: [node({ name: 'image', size: 200, type: 'image' })],
        downloadClean: [node({ name: 'dl', size: 300, type: 'download' })],
        systemLogClean: [node({ canDelete: true, name: 'audit', size: 400, type: 'log' })],
        uploadClean: [node({ name: 'up', size: 500, type: 'upload' })],
      }),
    );

    expect(scan.cleanableItems).toHaveLength(0);
    expect(scan.locked.map((category) => category.group)).toEqual([
      'backups',
      'logs',
      'docker',
      'files',
    ]);
    expect(scan.lockedSize).toBe(1500);
  });

  it('is stable against null lists and duplicate names', () => {
    const scan = normalizeScan(
      data({
        systemClean: [
          node({ name: 'same' }),
          node({ name: 'same', size: 4096 }),
        ],
      }),
    );

    expect(scan.cleanableItems).toHaveLength(1);
    expect(scan.cleanableItems[0]?.size).toBe(1024);
  });
});

describe('revalidateSelection', () => {
  const item = (name: string, size: number): CleanItem => ({
    group: 'system',
    key: cleanItemKey('upgrade', name),
    label: name,
    name,
    size,
    treeType: 'upgrade',
    type: 'upgrade',
  });

  it('sends unchanged items and skips changed or disappeared ones', () => {
    const previous = normalizeScan(
      data({
        systemClean: [
          node({ name: 'keep', size: 100 }),
          node({ name: 'grown', size: 200 }),
          node({ name: 'gone', size: 300 }),
          node({ name: 'unselected', size: 400 }),
        ],
      }),
    );
    const current = normalizeScan(
      data({
        systemClean: [
          node({ name: 'keep', size: 100 }),
          node({ name: 'grown', size: 250 }),
          node({ name: 'unselected', size: 400 }),
        ],
      }),
    );

    const selection = [item('keep', 100), item('grown', 200), item('gone', 300)];
    const result = revalidateSelection(previous, current, selection.map((entry) => entry.key));

    expect(result.sent.map((entry) => entry.name)).toEqual(['keep']);
    expect(result.changed.map((entry) => entry.name)).toEqual(['grown', 'gone']);
  });
});

describe('buildCleanRequest', () => {
  it('keeps only whitelisted named positive items and dedupes', () => {
    const items: CleanItem[] = [
      {
        group: 'system',
        key: cleanItemKey('upgrade', 'a'),
        label: 'a',
        name: 'a',
        size: 10,
        treeType: 'upgrade',
        type: 'upgrade',
      },
      {
        group: 'system',
        key: cleanItemKey('upgrade', 'a'),
        label: 'a',
        name: 'a',
        size: 10,
        treeType: 'upgrade',
        type: 'upgrade',
      },
      {
        group: 'backups',
        key: cleanItemKey('backup', 'b'),
        label: 'b',
        name: 'b',
        size: 20,
        treeType: 'backup',
        type: 'backup',
      },
      {
        group: 'system',
        key: cleanItemKey('upgrade', ''),
        label: 'empty',
        name: '  ',
        size: 30,
        treeType: 'upgrade',
        type: 'upgrade',
      },
      {
        group: 'system',
        key: cleanItemKey('upgrade', 'zero'),
        label: 'zero',
        name: 'zero',
        size: 0,
        treeType: 'upgrade',
        type: 'upgrade',
      },
    ];

    expect(buildCleanRequest(items)).toEqual([{ name: 'a', size: 10, treeType: 'upgrade' }]);
  });

  it('sends an empty body when nothing is cleanable', () => {
    expect(buildCleanRequest([])).toEqual([]);
    expect(ALLOWED_CLEAN_TYPES.has('backup')).toBe(false);
  });
});

describe('measureClean', () => {
  const item = (name: string, size: number): CleanItem => ({
    group: 'system',
    key: cleanItemKey('upgrade', name),
    label: name,
    name,
    size,
    treeType: 'upgrade',
    type: 'upgrade',
  });

  it('measures freed bytes from the rescan and lists leftovers as skipped', () => {
    const after = normalizeScan(
      data({
        systemClean: [
          node({ name: 'kept-in-use', size: 100 }),
          node({ name: 'untouched', size: 500 }),
        ],
      }),
    );

    const result = measureClean(
      [item('freed', 300), item('kept-in-use', 400)],
      after,
    );

    expect(result.expectedBytes).toBe(700);
    expect(result.freedBytes).toBe(300 + 300);
    expect(result.skipped.map((entry) => entry.name)).toEqual(['kept-in-use']);
    expect(result.sentCount).toBe(2);
    expect(result.remainingBytes).toBe(600);
    expect(result.remainingCount).toBe(2);
    expect(result.changed).toEqual([]);
  });
});
