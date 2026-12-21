import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';

import { useOverviewPollMs } from '@/core/preferences/preferences';
import { usePollingGate } from '@/core/query/polling';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import {
  fetchWebsiteDetail,
  fetchWebsiteDomains,
  fetchWebsiteSsl,
  fetchWebsites,
  websiteKeys,
} from '../api/websites';

/**
 * One website: detail, domains and (only when HTTPS is configured) the
 * certificate. The panel errors on `/websites/ssl/website/:id` for sites
 * without a certificate, so the list row gates that query.
 */
export function useWebsiteDetail(serverId: string, siteId: number, focused: boolean) {
  const active = usePollingGate(focused);
  const pollMs = useOverviewPollMs();
  const { server, session, sessionQuery } = useServerSession(serverId);

  const listQuery = useQuery({
    queryKey: websiteKeys.list(serverId),
    queryFn: () => fetchWebsites(session!),
    enabled: session != null,
    retry: false,
    staleTime: 30_000,
  });
  const summary = (listQuery.data ?? []).find((site) => site.id === siteId) ?? null;
  const hasSsl = summary != null && summary.sslDaysLeft != null;

  const detailQuery = useQuery({
    queryKey: websiteKeys.detail(serverId, siteId),
    queryFn: () => fetchWebsiteDetail(session!, siteId),
    enabled: session != null && siteId > 0,
    retry: false,
    staleTime: 0,
  });

  const domainsQuery = useQuery({
    queryKey: websiteKeys.domains(serverId, siteId),
    queryFn: () => fetchWebsiteDomains(session!, siteId),
    enabled: session != null && siteId > 0,
    retry: false,
    staleTime: 0,
  });

  const sslQuery = useQuery({
    queryKey: websiteKeys.ssl(serverId, siteId),
    queryFn: () => fetchWebsiteSsl(session!, siteId),
    enabled: session != null && siteId > 0 && hasSsl,
    refetchInterval: active ? pollMs : false,
    retry: false,
    staleTime: 0,
  });

  const detailRef = useRef(detailQuery);
  detailRef.current = detailQuery;
  const { refetch: refetchDomains } = domainsQuery;
  const refresh = useCallback(async () => {
    await Promise.all([
      detailRef.current.refetch(),
      listQuery.refetch(),
      sslQuery.refetch(),
      refetchDomains(),
    ]);
  }, [listQuery, refetchDomains, sslQuery]);

  return {
    active,
    detail: detailQuery.data ?? null,
    detailQuery,
    domains: domainsQuery.data ?? [],
    domainsQuery,
    hasSsl,
    listQuery,
    refresh,
    server,
    session,
    sessionQuery,
    ssl: hasSsl ? (sslQuery.data ?? null) : null,
    sslQuery,
    summary,
  };
}
