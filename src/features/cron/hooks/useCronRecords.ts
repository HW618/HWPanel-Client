import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useServerSession } from '@/features/servers/hooks/useServerSession';

import {
  cronKeys,
  fetchCronRecordLog,
  fetchCronRecords,
  fetchNextRuns,
  type RecordWindow,
} from '../api/cron';
import type { CronRecord } from '../api/types';

const RECORD_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const RECORD_POLL_MS = 3000;

function isRunning(record: CronRecord | undefined): boolean {
  return record?.status === 'Waiting' || record?.status === 'Running';
}

/** Execution history for one task; refreshes every 3s while a record runs. */
export function useCronRecords(serverId: string, cronjobId: number, enabled: boolean) {
  const { session } = useServerSession(serverId);

  const window = useMemo<RecordWindow>(() => {
    const end = new Date();
    const start = new Date(end.getTime() - RECORD_WINDOW_MS);
    return { endTime: end.toISOString(), startTime: start.toISOString() };
  }, []);

  const recordsQuery = useQuery({
    queryKey: cronKeys.records(serverId, cronjobId),
    queryFn: () => fetchCronRecords(session!, cronjobId, window),
    enabled: enabled && session != null && cronjobId > 0,
    refetchInterval: (query) => ((query.state.data ?? []).some(isRunning) ? RECORD_POLL_MS : false),
    retry: false,
    staleTime: 0,
  });

  return { records: recordsQuery.data ?? [], recordsQuery, window };
}

/** Full log text of one execution; polled while that record is still running. */
export function useCronRecordLog(serverId: string, recordId: number, running: boolean) {
  const { session } = useServerSession(serverId);

  const logQuery = useQuery({
    queryKey: cronKeys.log(serverId, recordId),
    queryFn: () => fetchCronRecordLog(session!, recordId),
    enabled: session != null && recordId > 0,
    refetchInterval: running ? RECORD_POLL_MS : false,
    retry: false,
    staleTime: 0,
  });

  return { logQuery, text: logQuery.data ?? '' };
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
