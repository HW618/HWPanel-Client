import { useQuery } from '@tanstack/react-query';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { appKeys, fetchAppDetail, fetchAppVersions, fetchUpgradeVersions } from '../api/apps';

/**
 * Catalog versions + the dynamic detail for the chosen version. Both are
 * static panel metadata, so they are cached for five minutes.
 */
export function useAppDetail(serverId: string, appId: number, key: string, version: string) {
  const { session, sessionQuery } = useServerSession(serverId);

  const versionsQuery = useQuery({
    queryKey: [serverId, 'apps', 'versionsByKey', key],
    queryFn: () => fetchAppVersions(session!, key),
    enabled: session != null && key.length > 0,
    retry: false,
    staleTime: 300_000,
  });

  // The first version is the default; derive it instead of writing it back to
  // state from an effect, so the detail query starts on the same render and the
  // install action is never briefly disabled.
  const effectiveVersion = version.length > 0 ? version : (versionsQuery.data?.[0] ?? '');

  const detailQuery = useQuery({
    queryKey: [serverId, 'apps', 'detail', appId, effectiveVersion],
    queryFn: () => fetchAppDetail(session!, appId, effectiveVersion),
    enabled: session != null && appId > 0 && effectiveVersion.length > 0,
    retry: false,
    staleTime: 300_000,
  });

  return { detailQuery, effectiveVersion, session, sessionQuery, versionsQuery };
}

/** Versions an installed app can be upgraded to; fetched only on demand. */
export function useUpgradeVersions(serverId: string, installId: number, enabled: boolean) {
  const { session } = useServerSession(serverId);

  return useQuery({
    queryKey: appKeys.versions(serverId, installId),
    queryFn: () => fetchUpgradeVersions(session!, installId),
    enabled: enabled && session != null && installId > 0,
    retry: false,
    staleTime: 0,
  });
}
