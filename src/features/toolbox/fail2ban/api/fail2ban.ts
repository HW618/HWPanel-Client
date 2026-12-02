import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import { parseFail2banBase, parseFail2banList } from './parse';
import type {
  Fail2banBase,
  Fail2banListKind,
  Fail2banLists,
  Fail2banServiceOperation,
} from './types';

export const fail2banKeys = {
  base: (serverId: string) => [serverId, 'toolbox', 'fail2ban', 'base'] as const,
  list: (serverId: string, kind: Fail2banListKind) =>
    [serverId, 'toolbox', 'fail2ban', 'list', kind] as const,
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

export async function fetchFail2banBase(session: PanelSession): Promise<Fail2banBase> {
  return parseFail2banBase(
    await requestOrThrow(session, { method: 'GET', path: '/toolbox/fail2ban/base' }),
  );
}

export async function fetchFail2banList(
  session: PanelSession,
  kind: Fail2banListKind,
): Promise<string[]> {
  return parseFail2banList(
    await requestOrThrow(session, {
      body: { status: kind },
      method: 'POST',
      path: '/toolbox/fail2ban/search',
    }),
  );
}

export async function fetchFail2banLists(session: PanelSession): Promise<Fail2banLists> {
  const [banned, ignore] = await Promise.all([
    fetchFail2banList(session, 'banned'),
    fetchFail2banList(session, 'ignore'),
  ]);
  return { banned, ignore };
}

/**
 * Replaces one list. The panel has no per-address endpoint:
 *   - `banned` → `fail2ban-client unban --all`, then ban exactly `ips`;
 *   - `ignore` → rewrite `ignoreip` to exactly `ips`.
 * Callers must therefore send the complete list, never just the delta.
 */
export async function setFail2banList(
  session: PanelSession,
  kind: Fail2banListKind,
  ips: readonly string[],
): Promise<void> {
  await requestOrThrow(session, {
    body: { ips: [...ips], operate: kind },
    method: 'POST',
    path: '/toolbox/fail2ban/operate/sshd',
  });
}

/** Starts/stops the service; list endpoints require an active service. */
export async function operateFail2banService(
  session: PanelSession,
  operation: Fail2banServiceOperation,
): Promise<void> {
  await requestOrThrow(session, {
    body: { operation },
    method: 'POST',
    path: '/toolbox/fail2ban/operate',
  });
}
