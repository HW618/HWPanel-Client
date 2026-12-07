import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import { parseBackupTargets } from './parse';
import type { CronBackupTarget } from './types';

export const BACKUP_TARGETS_QUERY_KEY = ['cron', 'backup-targets'] as const;

/** Existing backup targets only; never creates storage or reads credentials. */
export async function fetchBackupTargets(session: PanelSession): Promise<CronBackupTarget[]> {
  const outcome = await session.request<unknown>({
    body: { page: 1, pageSize: 50 },
    method: 'POST',
    path: '/backups/search',
  });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return parseBackupTargets(outcome.data);
}
