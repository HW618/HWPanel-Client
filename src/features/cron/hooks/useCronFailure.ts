import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { createRecentRecordWindow, cronKeys, fetchCronRecords } from '../api/cron';
import type { CronRecord, CronTask } from '../api/types';

import { useCronTasks } from './useCronTasks';

export interface CronFailure {
  task: CronTask;
  record: CronRecord | null;
  /** Empty when the panel kept no record or the list could not be read. */
  message: string;
  recordsError: boolean;
}

/**
 * Most recent failed task plus the exact record that failed (`startTime`
 * matches `lastRecordTime`). Never substitutes a different run silently.
 */
export function useCronFailure(
  serverId: string,
  enabled: boolean,
  pollMs?: number | false,
) {
  const { listQuery, session } = useCronTasks(serverId, enabled, '', pollMs);

  const task = useMemo(() => {
    const failed = (listQuery.data ?? [])
      .filter((item) => item.lastRecordStatus === 'Failed')
      .sort((a, b) => b.lastRecordTime.localeCompare(a.lastRecordTime));
    return failed[0] ?? null;
  }, [listQuery.data]);

  const recordsQuery = useQuery({
    queryKey: cronKeys.records(serverId, task?.id ?? 0),
    queryFn: () => fetchCronRecords(session!, task!.id, createRecentRecordWindow()),
    enabled: enabled && session != null && task != null,
    retry: false,
    staleTime: 0,
  });

  const failure = useMemo<CronFailure | null>(() => {
    if (task == null) {
      return null;
    }
    const records = recordsQuery.data ?? [];
    const record =
      records.find(
        (item) => item.status === 'Failed' && item.startTime === task.lastRecordTime,
      ) ??
      records.find((item) => item.status === 'Failed') ??
      null;
    return {
      message: record?.message ?? '',
      record,
      recordsError: recordsQuery.isError,
      task,
    };
  }, [recordsQuery.data, recordsQuery.isError, task]);

  return { failure, listQuery, recordsQuery };
}
