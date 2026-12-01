import { PanelSession } from '@/core/auth/PanelSession';
import type { CredentialVault, ServerRecord } from '@/core/servers';

import { buildPanelEndpoint } from './connection';
import { getServerRegistry, getServerVault } from './serverRegistry';

/** Builds the authenticated session for one saved server. */
export function createServerSession(
  record: ServerRecord,
  vault: CredentialVault,
): Promise<PanelSession> {
  return PanelSession.create({
    authMode: record.authMode,
    endpoint: buildPanelEndpoint({
      allowSelfSigned: record.allowSelfSigned,
      authMode: record.authMode,
      endpoint: record.endpoint,
      entrance: record.entrance,
    }),
    serverId: record.id,
    vault,
  });
}

export async function openServerSession(serverId: string): Promise<PanelSession> {
  const registry = await getServerRegistry();
  const record = await registry.get(serverId);
  if (record == null) {
    throw new Error(`Server "${serverId}" not found`);
  }
  return createServerSession(record, getServerVault());
}
