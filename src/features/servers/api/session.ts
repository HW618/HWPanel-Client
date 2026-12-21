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

/** Builds the authenticated session from an already loaded record. */
export function openServerSessionForRecord(record: ServerRecord): Promise<PanelSession> {
  return createServerSession(record, getServerVault());
}

export async function openServerSession(serverId: string): Promise<PanelSession> {
  const registry = await getServerRegistry();
  const record = await registry.get(serverId);
  if (record == null) {
    throw new Error(`Server "${serverId}" not found`);
  }
  return openServerSessionForRecord(record);
}
