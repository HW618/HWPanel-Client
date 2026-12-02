import type { CleanItem } from './api/types';

export type ToolboxTranslate = (key: string) => string;

const TYPE_LABEL_KEYS: Record<string, string> = {
  'build_cache': 'toolbox.cleanTypes.buildCache',
  'containers': 'toolbox.cleanTypes.containers',
  'images': 'toolbox.cleanTypes.images',
  'tmp_backup': 'toolbox.cleanTypes.tmpBackup',
  'volumes': 'toolbox.cleanTypes.volumes',
};

/** Panel labels for whole-class nodes are English; file rows keep their names. */
export function cleanItemLabel(item: CleanItem, t: ToolboxTranslate): string {
  const key = TYPE_LABEL_KEYS[item.type];
  return key == null ? item.label : t(key);
}

export type CleanTagKey =
  | 'toolbox.cleanTags.tmpBackup'
  | 'toolbox.cleanTags.unknown'
  | 'toolbox.cleanTags.volumes'
  | 'toolbox.cleanTags.whole';

export interface CleanItemTag {
  key: CleanTagKey;
  tone: 'neutral' | 'warning';
}

export function cleanItemTag(item: CleanItem): CleanItemTag | null {
  switch (item.type) {
    case 'images':
    case 'containers':
    case 'build_cache':
      return { key: 'toolbox.cleanTags.whole', tone: 'neutral' };
    case 'volumes':
      return { key: 'toolbox.cleanTags.volumes', tone: 'warning' };
    case 'tmp_backup':
      return { key: 'toolbox.cleanTags.tmpBackup', tone: 'warning' };
    case 'unknown_backup':
      return { key: 'toolbox.cleanTags.unknown', tone: 'warning' };
    default:
      return null;
  }
}
