import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import { parseCronAlertChannels } from './parse';
import type { CronAlertChannel } from './types';

/**
 * Enabled alert channels available to cronjob alerts. The panel keeps the
 * channel config (which may contain credentials) server-side; the client only
 * needs the id, type and title to build `alertMethod`.
 */
export async function fetchCronAlertChannels(
  session: PanelSession,
): Promise<CronAlertChannel[]> {
  const outcome = await session.request<unknown>({
    body: { excludeTypes: [] },
    method: 'POST',
    path: '/alert/config/info',
  });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return parseCronAlertChannels(outcome.data);
}
