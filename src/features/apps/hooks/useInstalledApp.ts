import { useQuery } from '@tanstack/react-query';

import { appKeys, fetchInstalledParams } from '../api/apps';

import { useInstalledApps } from './useInstalledApps';

/** One installed app row (found in the list) plus its read-only parameters. */
export function useInstalledApp(serverId: string, installId: number, focused: boolean) {
  const { active, listQuery, refresh, server, session, sessionQuery } = useInstalledApps(
    serverId,
    focused,
  );

  const app = listQuery.data?.find((item) => item.id === installId) ?? null;

  const paramsQuery = useQuery({
    queryKey: appKeys.params(serverId, installId),
    queryFn: () => fetchInstalledParams(session!, installId),
    enabled: session != null && installId > 0,
    retry: false,
    staleTime: 0,
  });

  return {
    active,
    app,
    listQuery,
    paramsQuery,
    refresh,
    server,
    session,
    sessionQuery,
  };
}
