import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { fetchSshLoginLogs } from '@/features/logs/api/logs';
import type { PanelLogPage, SshLoginLog } from '@/features/logs/api/types';

import { parseSshStatus } from './parse';
import type { SshServiceOperation, SshStatus } from './types';

export const sshKeys = {
  status: (serverId: string) => [serverId, 'toolbox', 'ssh', 'status'] as const,
  logins: (serverId: string) => [serverId, 'toolbox', 'ssh', 'logins'] as const,
};

/** Read-only: the panel also exposes update/file endpoints, which we never call. */
export async function fetchSshStatus(session: PanelSession): Promise<SshStatus> {
  const outcome = await session.request<unknown>({
    method: 'POST',
    path: '/hosts/ssh/search',
  });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return parseSshStatus(outcome.data);
}

/** Starts/stops sshd only; configuration edits stay in the panel Web UI. */
export async function operateSshService(
  session: PanelSession,
  operation: SshServiceOperation,
): Promise<void> {
  const outcome = await session.request<unknown>({
    body: { operation },
    method: 'POST',
    path: '/hosts/ssh/operate',
  });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
}

/** Recent SSH logins reuse the M2 log source; no second query shape. */
export async function fetchRecentSshLogins(
  session: PanelSession,
): Promise<PanelLogPage<SshLoginLog>> {
  return fetchSshLoginLogs(session, { page: 1, pageSize: 5 });
}
