import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

import {
  parseCleanData,
  parseFail2banBase,
  parseIpList,
  parseSshInfo,
  parseSshLogs,
} from './parse';
import type {
  CleanData,
  CleanSubmitItem,
  Fail2banBase,
  Fail2banConfigKey,
  Fail2banList,
  Fail2banOperation,
  SshInfo,
  SshLog,
  SshLogStatus,
} from './types';

export const toolboxKeys = {
  clean: (serverId: string) => [serverId, 'toolbox', 'clean'] as const,
  fail2ban: (serverId: string) => [serverId, 'toolbox', 'fail2ban'] as const,
  fail2banList: (serverId: string, list: Fail2banList) =>
    [serverId, 'toolbox', 'fail2ban', list] as const,
  ssh: (serverId: string) => [serverId, 'toolbox', 'ssh'] as const,
  sshLogs: (serverId: string, status: SshLogStatus, info: string) =>
    [serverId, 'logs', 'ssh', status, info] as const,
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

export async function scanCleanup(session: PanelSession): Promise<CleanData> {
  return parseCleanData(
    await requestOrThrow(session, {
      body: {},
      method: 'POST',
      path: '/toolbox/scan',
      timeoutMs: 60_000,
    }),
  );
}

export async function runCleanup(session: PanelSession, items: CleanSubmitItem[]): Promise<void> {
  await requestOrThrow(session, {
    body: items,
    method: 'POST',
    path: '/toolbox/clean',
    timeoutMs: 300_000,
  });
}

export async function fetchSshInfo(session: PanelSession): Promise<SshInfo> {
  return parseSshInfo(
    await requestOrThrow(session, {
      body: {},
      method: 'POST',
      path: '/hosts/ssh/search',
      timeoutMs: 40_000,
    }),
  );
}

export async function operateSsh(
  session: PanelSession,
  operation: 'start' | 'stop',
): Promise<void> {
  await requestOrThrow(session, {
    body: { operation },
    method: 'POST',
    path: '/hosts/ssh/operate',
    timeoutMs: 40_000,
  });
}

export function createSshLogWindow(now: Date = new Date()): {
  endTime: string;
  startTime: string;
} {
  return {
    endTime: now.toISOString(),
    startTime: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString(),
  };
}

export async function fetchSshLogs(
  session: PanelSession,
  status: SshLogStatus,
  info = '',
): Promise<SshLog[]> {
  const window = createSshLogWindow();
  return parseSshLogs(
    await requestOrThrow(session, {
      body: {
        Status: status,
        endTime: window.endTime,
        info,
        page: 1,
        pageSize: 100,
        startTime: window.startTime,
      },
      method: 'POST',
      path: '/hosts/ssh/log',
      timeoutMs: 40_000,
    }),
  );
}

export async function fetchFail2banBase(session: PanelSession): Promise<Fail2banBase> {
  return parseFail2banBase(
    await requestOrThrow(session, {
      method: 'GET',
      path: '/toolbox/fail2ban/base',
    }),
  );
}

export async function fetchFail2banIps(
  session: PanelSession,
  list: Fail2banList,
): Promise<string[]> {
  return parseIpList(
    await requestOrThrow(session, {
      body: { status: list },
      method: 'POST',
      path: '/toolbox/fail2ban/search',
    }),
  );
}

export async function updateFail2banIps(
  session: PanelSession,
  list: Fail2banList,
  ips: string[],
): Promise<void> {
  await requestOrThrow(session, {
    body: { ips, operate: list },
    method: 'POST',
    path: '/toolbox/fail2ban/operate/sshd',
    timeoutMs: 300_000,
  });
}

export async function operateFail2ban(
  session: PanelSession,
  operation: Fail2banOperation,
): Promise<void> {
  await requestOrThrow(session, {
    body: { operation },
    method: 'POST',
    path: '/toolbox/fail2ban/operate',
    timeoutMs: 300_000,
  });
}

export async function updateFail2banConfig(
  session: PanelSession,
  key: Fail2banConfigKey,
  value: string,
): Promise<void> {
  await requestOrThrow(session, {
    body: { key, value },
    method: 'POST',
    path: '/toolbox/fail2ban/update',
    timeoutMs: 300_000,
  });
}
