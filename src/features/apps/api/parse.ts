import type {
  AppDetail,
  AppFormField,
  AppTag,
  CatalogApp,
  InstalledApp,
  InstalledParam,
} from './types';

type UnknownRecord = Record<string, unknown>;

function recordOf(value: unknown): UnknownRecord {
  return typeof value === 'object' && value !== null ? (value as UnknownRecord) : {};
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function numOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function boolOf(value: unknown): boolean {
  return value === true;
}

function itemsOf(payload: unknown): unknown[] {
  const items = recordOf(payload).items;
  return Array.isArray(items) ? items : [];
}

export function parseTags(payload: unknown): AppTag[] {
  return Array.isArray(payload)
    ? payload.map((raw) => {
        const tag = recordOf(raw);
        const key = textOf(tag.key);
        return { key, label: textOf(tag.name) || key };
      })
    : [];
}

export function parseCatalogItems(payload: unknown): CatalogApp[] {
  return itemsOf(payload).map((raw) => {
    const item = recordOf(raw);
    return {
      description: textOf(item.description),
      icon: textOf(item.icon),
      id: numOf(item.id),
      installed: boolOf(item.installed),
      key: textOf(item.key),
      name: textOf(item.name),
      type: textOf(item.type),
    };
  });
}

export function parseAppVersions(payload: unknown): string[] {
  const versions = recordOf(payload).versions;
  return Array.isArray(versions)
    ? versions.filter((value): value is string => typeof value === 'string')
    : [];
}

export function parseFormFields(payload: unknown): AppFormField[] {
  const fields = recordOf(payload).formFields;
  if (!Array.isArray(fields)) {
    return [];
  }
  return fields.map((raw) => {
    const field = recordOf(raw);
    const values = Array.isArray(field.values)
      ? field.values.map((entry) => {
          const option = recordOf(entry);
          return { label: textOf(option.label), value: textOf(option.value) };
        })
      : null;

    return {
      defaultValue: field.default == null ? '' : String(field.default),
      envKey: textOf(field.envKey),
      label: textOf(field.labelZh) || textOf(field.labelEn) || textOf(field.envKey),
      random: boolOf(field.random),
      required: boolOf(field.required),
      rule: textOf(field.rule),
      type: textOf(field.type) || 'text',
      values,
    };
  });
}

export function parseAppDetail(payload: unknown): AppDetail {
  const detail = recordOf(payload);
  return {
    appId: numOf(detail.appId),
    dockerCompose: textOf(detail.dockerCompose),
    formFields: parseFormFields(recordOf(detail.params)),
    hostMode: boolOf(detail.hostMode),
    id: numOf(detail.id),
    version: textOf(detail.version),
  };
}

export function parseInstalledItems(payload: unknown): InstalledApp[] {
  return itemsOf(payload).map((raw) => {
    const item = recordOf(raw);
    return {
      appKey: textOf(item.appKey),
      appName: textOf(item.appName),
      canUpdate: boolOf(item.canUpdate),
      container: textOf(item.container),
      createdAt: textOf(item.createdAt),
      httpPort: numOf(item.httpPort),
      icon: textOf(item.icon),
      id: numOf(item.id),
      name: textOf(item.name),
      path: textOf(item.path),
      status: textOf(item.status),
      version: textOf(item.version),
    };
  });
}

const SENSITIVE_KEY = /(password|passwd|secret|token|api[_-]?key|private[_-]?key)/i;

export function parseInstalledParams(payload: unknown): InstalledParam[] {
  const params = recordOf(payload).params;
  if (!Array.isArray(params)) {
    return [];
  }
  return params.map((raw) => {
    const param = recordOf(raw);
    const key = textOf(param.key);
    return {
      key,
      label: textOf(param.labelZh) || textOf(param.labelEn) || key,
      sensitive: textOf(param.type) === 'password' || SENSITIVE_KEY.test(key),
      value: param.value == null ? '' : String(param.value),
    };
  });
}
