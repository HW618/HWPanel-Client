import type { PanelSession } from '@/core/auth/PanelSession';

/**
 * Full process list over `GET /process/ws` (U5 resolved on v2.5.1):
 * send `{"type":"ps"}` and receive a JSON array of `PsProcessData`.
 * Read-only: the contract exposes no list-level stop/kill, and the UI must
 * never add one (AC-03.2 / AC-08).
 */

export interface ProcessInfo {
  pid: number;
  name: string;
  user?: string;
  status?: string;
  cpuPercent: number;
  memMB: number;
}

export interface ProcessStreamHandlers {
  onRows: (rows: ProcessInfo[]) => void;
  onClose: (reason?: string) => void;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function num(source: Record<string, unknown>, key: string): number {
  const value = source[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function text(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

export function parseProcessStream(payload: string): ProcessInfo[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload) as unknown;
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) {
    return [];
  }

  const rows: ProcessInfo[] = [];
  for (const entry of parsed) {
    const source = record(entry);
    if (source == null) {
      continue;
    }
    const pid = num(source, 'PID');
    const name = text(source, 'name');
    if (pid <= 0 || name == null) {
      continue;
    }
    rows.push({
      pid,
      name,
      user: text(source, 'username'),
      status: text(source, 'status'),
      cpuPercent: num(source, 'cpuValue'),
      memMB: Math.round((num(source, 'rssValue') / (1024 * 1024)) * 10) / 10,
    });
  }
  return rows;
}

/** Opens the stream and asks for the first snapshot; resolves with a closer. */
export async function openProcessStream(
  session: PanelSession,
  handlers: ProcessStreamHandlers,
): Promise<() => Promise<void>> {
  const socket = await session.openWebSocket({
    path: '/process/ws',
    onClose: (reason) => handlers.onClose(reason),
    onMessage: (text) => handlers.onRows(parseProcessStream(text)),
  });
  await socket.send(JSON.stringify({ type: 'ps' }));
  return () => socket.close();
}
