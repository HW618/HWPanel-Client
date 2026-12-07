/**
 * Local AI audit (roadmap §9.4). Only tool metadata: never keys, tokens,
 * arguments, tool output or log bodies.
 */

import Storage from 'expo-sqlite/kv-store';

const AUDIT_KEY = 'hwpanel.ai.audit';
const MAX_RECORDS = 100;

export type AuditKind = 'read' | 'write';
export type AuditConfirm = 'auto' | 'user';
export type AuditResult = 'success' | 'failed';

export interface AuditRecord {
  id: string;
  at: string;
  tool: string;
  kind: AuditKind;
  instanceId: string;
  instanceName: string;
  confirm: AuditConfirm;
  result: AuditResult;
}

export type AuditDraft = Omit<AuditRecord, 'id' | 'at'>;

function idOf(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function isRecord(value: unknown): value is AuditRecord {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.at === 'string' &&
    typeof record.tool === 'string' &&
    (record.kind === 'read' || record.kind === 'write') &&
    typeof record.instanceId === 'string' &&
    typeof record.instanceName === 'string' &&
    (record.confirm === 'auto' || record.confirm === 'user') &&
    (record.result === 'success' || record.result === 'failed')
  );
}

export async function listAudit(): Promise<AuditRecord[]> {
  try {
    const raw = await Storage.getItem(AUDIT_KEY);
    if (raw == null) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isRecord) : [];
  } catch {
    return [];
  }
}

export async function appendAudit(draft: AuditDraft): Promise<void> {
  const records = await listAudit();
  const next: AuditRecord[] = [{ ...draft, at: new Date().toISOString(), id: idOf() }, ...records];
  await Storage.setItem(AUDIT_KEY, JSON.stringify(next.slice(0, MAX_RECORDS)));
}
