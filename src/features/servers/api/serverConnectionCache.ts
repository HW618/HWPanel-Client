import type { QueryClient } from '@tanstack/react-query';

import type { PanelSession } from '@/core/auth/PanelSession';
import type { ServerRecord } from '@/core/servers/types';
import { openServerSessionForRecord } from './session';

export const serverConnectionKeys = {
  record: (serverId: string) => [serverId, 'record'] as const,
  session: (serverId: string) => [serverId, 'session'] as const,
};

export async function replaceServerConnection(client: QueryClient, record: ServerRecord) {
  const partition = { queryKey: [record.id] };
  const sessionKey = serverConnectionKeys.session(record.id);
  const recordKey = serverConnectionKeys.record(record.id);
  let session: PanelSession | undefined;
  try {
    session = await openServerSessionForRecord(record);
  } finally {
    await client.cancelQueries(partition);
    client.removeQueries({
      ...partition,
      predicate: ({ queryKey }) => queryKey[1] !== sessionKey[1] && queryKey[1] !== recordKey[1],
    });
    client.setQueryData(recordKey, record);
    if (session != null) {
      client.setQueryData(sessionKey, session);
    } else {
      await client.resetQueries({ queryKey: sessionKey, exact: true });
    }
  }
}
