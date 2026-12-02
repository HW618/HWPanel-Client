import type { CleanData, CleanItem, CleanTree } from '../api/types';
import {
  buildCleanRequest,
  cleanGroupOf,
  cleanItemKey,
  cleanItemNeedsCaution,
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
  it('passes deletable leaves through, including panel old files', () => {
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

    expect(scan.cleanableItems.map((item) => item.name)).toEqual(['a', 'e', 'd']);
    expect(scan.cleanableSize).toBe(4096);
    expect(scan.cleanable.map((category) => category.group)).toEqual([
      'system',
      'panelFiles',
    ]);
    expect(scan.locked).toHaveLength(0);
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
      cleanItemKey('upgrade', 'nested'),
      cleanItemKey('upgrade', 'agent.tar.gz'),
    ]);
    // Panel's isCheck is ignored; the product always starts unselected.
    expect(scan.cleanableItems.every((item) => item.size > 0)).toBe(true);
  });

  it('opens backup, log, Docker and file classes as selectable groups', () => {
    const scan = normalizeScan(
      data({
        backupClean: [
          node({ name: '', size: 100, type: 'tmp_backup' }),
          node({
            children: [
              node({ name: '/opt/1panel/backup/website/old.tar.gz', size: 40, type: 'unknown_backup' }),
            ],
            canDelete: false,
            name: '/opt/1panel/backup/website',
            size: 40,
            type: 'unknown_backup',
          }),
        ],
        containerClean: [
          node({ name: '', size: 200, type: 'images' }),
          node({ name: '', size: 0, type: 'volumes' }),
        ],
        downloadClean: [node({ name: 'dl.zip', size: 300, type: 'download_website' })],
        systemLogClean: [
          node({
            children: [node({ name: '1Panel.log', size: 400, type: 'system_log' })],
            canDelete: false,
            name: '',
            size: 400,
            type: 'system_log',
          }),
        ],
        uploadClean: [node({ name: 'up.zip', size: 500, type: 'upload_website' })],
      }),
    );

    expect(scan.cleanable.map((category) => category.group)).toEqual([
      'backups',
      'logs',
      'docker',
      'files',
    ]);
    expect(scan.cleanableItems.map((item) => item.type)).toEqual([
      'tmp_backup',
      'unknown_backup',
      'system_log',
      'images',
      'upload_website',
      'download_website',
    ]);
    expect(scan.cleanableSize).toBe(1540);
    expect(cleanItemNeedsCaution('tmp_backup')).toBe(true);
    expect(cleanItemNeedsCaution('unknown_backup')).toBe(true);
    expect(cleanItemNeedsCaution('images')).toBe(false);
    expect(scan.locked).toHaveLength(0);
  });

  it('keeps unknown and non-deletable types locked', () => {
    const scan = normalizeScan(
      data({
        backupClean: [node({ name: 'mystery', size: 100, type: 'backup' })],
        containerClean: [node({ name: 'image', size: 200, type: 'image' })],
      }),
    );

    expect(scan.cleanableItems).toHaveLength(0);
    // Unsupported tree types have no group of their own and fall back to "files".
    expect(scan.locked.map((category) => category.group)).toEqual(['files']);
    expect(scan.lockedSize).toBe(300);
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
    expect(result.changed.map((entry) => entry.name)).toEqual(['gone', 'grown']);
  });
});

describe('cleanGroupOf', () => {
  it('maps supported panel tree types and rejects the rest', () => {
    expect(cleanGroupOf('upgrade')).toBe('system');
    expect(cleanGroupOf('1panel_original')).toBe('panelFiles');
    expect(cleanGroupOf('unknown_backup')).toBe('backups');
    expect(cleanGroupOf('system_log')).toBe('logs');
    expect(cleanGroupOf('build_cache')).toBe('docker');
    expect(cleanGroupOf('download_website')).toBe('files');
    expect(cleanGroupOf('backup')).toBeNull();
    expect(cleanGroupOf('image')).toBeNull();
    expect(cleanGroupOf('log')).toBeNull();
  });
});

describe('buildCleanRequest', () => {
  const entry = (
    type: string,
    name: string,
    size: number,
    group: CleanItem['group'] = cleanGroupOf(type) ?? 'files',
  ): CleanItem => ({
    group,
    key: cleanItemKey(type, name),
    label: name,
    name,
    size,
    treeType: type,
    type,
  });

  it('keeps supported positive items and dedupes', () => {
    const items = [
      entry('upgrade', 'a', 10),
      entry('upgrade', 'a', 10),
      entry('unknown_backup', '/opt/1panel/backup/b', 20),
      entry('backup', 'c', 30),
      entry('upgrade', '  ', 40),
      entry('upgrade', 'zero', 0),
    ];

    expect(buildCleanRequest(items)).toEqual([
      { name: 'a', size: 10, treeType: 'upgrade' },
      { name: '/opt/1panel/backup/b', size: 20, treeType: 'unknown_backup' },
    ]);
  });

  it('allows empty names only for whole-class Docker and tmp backup types', () => {
    const items = [
      entry('containers', '', 100),
      entry('images', '', 200),
      entry('volumes', '', 300),
      entry('build_cache', '', 400),
      entry('tmp_backup', '', 500),
      entry('system_log', '', 600),
    ];

    expect(buildCleanRequest(items)).toEqual([
      { name: '', size: 100, treeType: 'containers' },
      { name: '', size: 200, treeType: 'images' },
      { name: '', size: 300, treeType: 'volumes' },
      { name: '', size: 400, treeType: 'build_cache' },
      { name: '', size: 500, treeType: 'tmp_backup' },
    ]);
  });

  it('sends an empty body when nothing is cleanable', () => {
    expect(buildCleanRequest([])).toEqual([]);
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
