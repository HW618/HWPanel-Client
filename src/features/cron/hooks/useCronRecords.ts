import { useQuery } from '@tanstack/react-query';

import { formatNextRuns } from '@/core/cron/next-runs';
import { usePollingGate } from '@/core/query/polling';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import {
  createRecentRecordWindow,
  cronKeys,
  fetchCronRecordLog,
  fetchCronRecords,
  fetchNextRuns,
} from '../api/cron';
import type { CronRecord } from '../api/types';

const RECORD_POLL_MS = 3000;

function isRunning(record: CronRecord | undefined): boolean {
  return record?.status === 'Waiting' || record?.status === 'Running';
}

/** Execution history for one task; refreshes every 3s while a record runs. */
export function useCronRecords(serverId: string, cronjobId: number, enabled: boolean) {
  const { session } = useServerSession(serverId);
  const active = usePollingGate(enabled);

  const recordsQuery = useQuery({
    queryKey: cronKeys.records(serverId, cronjobId),
    queryFn: () => fetchCronRecords(session!, cronjobId, createRecentRecordWindow()),
    enabled: active && session != null && cronjobId > 0,
    refetchInterval: (query) =>
      active && (query.state.data ?? []).some(isRunning) ? RECORD_POLL_MS : false,
    retry: false,
    staleTime: 0,
  });

  return { records: recordsQuery.data ?? [], recordsQuery };
}

/**
 * Full log text of one execution; polled while that record is still running,
 * gated on screen focus plus foreground like every other poller.
 */
export function useCronRecordLog(
  serverId: string,
  recordId: number,
  running: boolean,
  enabled = true,
) {
  const { session } = useServerSession(serverId);
  const active = usePollingGate(enabled);

  const logQuery = useQuery({
    queryKey: cronKeys.log(serverId, recordId),
    queryFn: () => fetchCronRecordLog(session!, recordId),
    enabled: active && session != null && recordId > 0,
    refetchInterval: active && running ? RECORD_POLL_MS : false,
    retry: false,
    staleTime: 0,
  });

  return { logQuery, text: logQuery.data ?? '' };
}

/** Up to five upcoming runs for the schedule editor (display only). */
export function useCronNextRuns(serverId: string, spec: string, enabled = true) {
  const { session } = useServerSession(serverId);
  const firstSpec = spec.split('&&')[0]?.trim() ?? '';

  const nextQuery = useQuery({
    queryKey: [...cronKeys.next(serverId, firstSpec), 'list'],
    queryFn: () => fetchNextRuns(session!, firstSpec),
    enabled: enabled && session != null && firstSpec.length > 0,
    retry: false,
    staleTime: 60_000,
  });

  return { next: formatNextRuns(nextQuery.data ?? []), nextQuery };
}

/** First upcoming run from the panel scheduler (display only). */
export function useCronNextRun(serverId: string, spec: string) {
  const { session } = useServerSession(serverId);
  const firstSpec = spec.split('&&')[0]?.trim() ?? '';

  const nextQuery = useQuery({
    queryKey: cronKeys.next(serverId, firstSpec),
    queryFn: () => fetchNextRuns(session!, firstSpec),
    enabled: session != null && firstSpec.length > 0,
    retry: false,
    staleTime: 60_000,
  });

  return { next: nextQuery.data?.[0] ?? '', nextQuery };
}
