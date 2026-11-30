import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import {
  parseAppDetail,
  parseAppVersions,
  parseCatalogItems,
  parseInstalledItems,
  parseInstalledParams,
  parseTags,
} from './parse';
import type {
  AppDetail,
  AppOperation,
  AppTag,
  CatalogApp,
  InstalledApp,
  InstalledParam,
} from './types';

export const appKeys = {
  catalog: (serverId: string) => [serverId, 'apps', 'catalog'] as const,
  installed: (serverId: string) => [serverId, 'apps', 'installed'] as const,
  params: (serverId: string, id: number) => [serverId, 'apps', 'params', id] as const,
  tags: (serverId: string) => [serverId, 'apps', 'tags'] as const,
  versions: (serverId: string, installId: number) =>
    [serverId, 'apps', 'versions', installId] as const,
};

async function requestOrThrow<T>(
  session: PanelSession,
  request: Parameters<PanelSession['request']>[0],
): Promise<T> {
  const outcome = await session.request<T>(request);
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return outcome.data;
}

export async function fetchAppTags(session: PanelSession): Promise<AppTag[]> {
  return parseTags(await requestOrThrow(session, { method: 'GET', path: '/apps/tags' }));
}

export async function fetchCatalog(
  session: PanelSession,
  input: { tags: readonly string[]; name: string },
): Promise<CatalogApp[]> {
  return parseCatalogItems(
    await requestOrThrow(session, {
      body: { name: input.name, page: 1, pageSize: 100, tags: [...input.tags] },
      method: 'POST',
      path: '/apps/search',
    }),
  );
}

export async function fetchAppVersions(session: PanelSession, key: string): Promise<string[]> {
  return parseAppVersions(
    await requestOrThrow(session, { method: 'GET', path: `/apps/${encodeURIComponent(key)}` }),
  );
}

export async function fetchAppDetail(
  session: PanelSession,
  appId: number,
  version: string,
): Promise<AppDetail> {
  return parseAppDetail(
    await requestOrThrow(session, {
      method: 'GET',
      path: `/apps/detail/${appId}/${encodeURIComponent(version)}/app`,
    }),
  );
}

export interface InstallAppInput {
  appDetailId: number;
  name: string;
  params: Record<string, string>;
  taskId: string;
}

/** Returns the caller-generated taskID so the progress page can poll it. */
export async function installApp(session: PanelSession, input: InstallAppInput): Promise<string> {
  const data = await requestOrThrow<unknown>(session, {
    body: {
      advanced: true,
      allowPort: false,
      appDetailId: input.appDetailId,
      dockerCompose: '',
      editCompose: false,
      name: input.name,
      params: input.params,
      pullImage: true,
      restartPolicy: 'always',
      taskID: input.taskId,
      type: 'app',
    },
    method: 'POST',
    path: '/apps/install',
    timeoutMs: 120_000,
  });
  const record = (data ?? {}) as { taskID?: unknown };
  return typeof record.taskID === 'string' && record.taskID.length > 0
    ? record.taskID
    : input.taskId;
}

export async function fetchInstalledApps(session: PanelSession): Promise<InstalledApp[]> {
  return parseInstalledItems(
    await requestOrThrow(session, {
      body: { all: true, name: '', page: 1, pageSize: 100, sync: false, type: '' },
      method: 'POST',
      path: '/apps/installed/search',
    }),
  );
}

export async function fetchInstalledParams(
  session: PanelSession,
  installId: number,
): Promise<InstalledParam[]> {
  return parseInstalledParams(
    await requestOrThrow(session, {
      method: 'GET',
      path: `/apps/installed/params/${installId}`,
    }),
  );
}

export async function checkAppName(
  session: PanelSession,
  key: string,
  name: string,
): Promise<boolean> {
  const data = await requestOrThrow<unknown>(session, {
    body: { key, name },
    method: 'POST',
    path: '/apps/installed/check',
  });
  return (data as { isExist?: unknown } | null)?.isExist === true;
}

export interface UpgradeVersion {
  version: string;
  detailId: number;
}

export async function fetchUpgradeVersions(
  session: PanelSession,
  installId: number,
): Promise<UpgradeVersion[]> {
  const data = await requestOrThrow<unknown>(session, {
    body: { appInstallID: installId },
    method: 'POST',
    path: '/apps/installed/update/versions',
  });
  return Array.isArray(data)
    ? data.map((raw) => {
        const item = (raw ?? {}) as { version?: unknown; detailId?: unknown };
        return {
          detailId: typeof item.detailId === 'number' ? item.detailId : 0,
          version: typeof item.version === 'string' ? item.version : '',
        };
      })
    : [];
}

export interface OperateAppInput {
  installId: number;
  operate: AppOperation;
  taskId: string;
  detailId?: number;
  backup?: boolean;
  deleteImage?: boolean;
  forceDelete?: boolean;
  deleteBackup?: boolean;
}

export async function operateApp(session: PanelSession, input: OperateAppInput): Promise<void> {
  const body: Record<string, unknown> = {
    installId: input.installId,
    operate: input.operate,
    taskID: input.taskId,
  };
  if (input.detailId != null) {
    body.detailId = input.detailId;
  }
  if (input.backup != null) {
    body.backup = input.backup;
  }
  if (input.deleteImage != null) {
    body.deleteImage = input.deleteImage;
  }
  if (input.forceDelete != null) {
    body.forceDelete = input.forceDelete;
  }
  if (input.deleteBackup != null) {
    body.deleteBackup = input.deleteBackup;
  }

  await requestOrThrow(session, {
    body,
    method: 'POST',
    path: '/apps/installed/op',
    timeoutMs: 120_000,
  });
}
