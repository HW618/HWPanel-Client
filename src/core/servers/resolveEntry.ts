import type { Entry, ServerRecord } from './types';

/**
 * AC-01.1 / AC-01.2 / AC-01.3. A default server is entered even when it is
 * offline; the dashboard owns the offline error card (PRD §4.1).
 */
export function resolveEntry(records: readonly ServerRecord[]): Entry {
  if (records.length === 0) {
    return { kind: 'servers-empty' };
  }

  const defaultServer = records.find((record) => record.isDefault);
  if (!defaultServer) {
    return { kind: 'servers-list' };
  }

  return { kind: 'dashboard', serverId: defaultServer.id };
}
