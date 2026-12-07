import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

/** Read-only MCP service status (contracts/api/ai.md). Session auth only. */
export interface PanelMcpStatus {
  containerName: string;
  dockerImage: string;
  enabled: boolean;
  endpoint: string;
  installed: boolean;
  installing: boolean;
  protocol: string;
  ready: boolean;
  reason: string;
  status: string;
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function parsePanelMcpStatus(payload: unknown): PanelMcpStatus {
  const data =
    typeof payload === 'object' && payload !== null
      ? (payload as Record<string, unknown>)
      : {};
  return {
    containerName: textOf(data.containerName),
    dockerImage: textOf(data.dockerImage),
    enabled: data.enabled === true,
    endpoint: textOf(data.endpoint),
    installed: data.installed === true,
    installing: data.installing === true,
    protocol: textOf(data.protocol),
    ready: data.ready === true,
    reason: textOf(data.reason),
    status: textOf(data.status),
  };
}

export async function fetchPanelMcpStatus(session: PanelSession): Promise<PanelMcpStatus> {
  const outcome = await session.request<unknown>({ method: 'GET', path: '/core/mcp/status' });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return parsePanelMcpStatus(outcome.data);
}
