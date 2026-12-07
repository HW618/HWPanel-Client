import type { AiToolDefinition, McpHandshake } from './types';

export type McpErrorKind = 'auth' | 'network' | 'protocol' | 'tool';

export class McpError extends Error {
  readonly kind: McpErrorKind;

  constructor(kind: McpErrorKind, message: string) {
    super(message);
    this.name = 'McpError';
    this.kind = kind;
  }
}

interface RpcResponse {
  json: unknown;
  sessionId: string;
}

function parseSse(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    return JSON.parse(trimmed);
  }
  let last: unknown = null;
  for (const line of trimmed.split('\n')) {
    if (!line.startsWith('data:')) {
      continue;
    }
    const payload = line.slice(5).trim();
    if (payload.length === 0 || payload === '[DONE]') {
      continue;
    }
    last = JSON.parse(payload);
  }
  return last;
}

async function postRpc(
  endpoint: string,
  token: string,
  sessionId: string,
  body: Record<string, unknown>,
  timeoutMs = 20_000,
  signal?: AbortSignal,
): Promise<RpcResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (signal?.aborted === true) {
    controller.abort();
  } else {
    signal?.addEventListener('abort', onAbort);
  }
  try {
    let response: Response;
    try {
      response = await fetch(endpoint, {
        body: JSON.stringify({ jsonrpc: '2.0', ...body }),
        headers: {
          Accept: 'application/json, text/event-stream',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...(sessionId.length > 0 ? { 'Mcp-Session-Id': sessionId } : {}),
        },
        method: 'POST',
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new McpError('network', 'MCP request timed out');
      }
      throw new McpError('network', error instanceof Error ? error.message : 'MCP network error');
    }

    if (response.status === 401 || response.status === 403) {
      throw new McpError('auth', 'MCP credential rejected');
    }
    if (!response.ok) {
      throw new McpError('protocol', `MCP returned ${response.status}`);
    }

    const nextSession = response.headers.get('mcp-session-id') ?? sessionId;
    const text = await response.text();
    if (body.id == null || text.trim().length === 0) {
      return { json: null, sessionId: nextSession };
    }
    let json: unknown;
    try {
      json = parseSse(text);
    } catch {
      throw new McpError('protocol', 'MCP response is not JSON-RPC');
    }
    const record =
      typeof json === 'object' && json !== null ? (json as Record<string, unknown>) : {};
    if (record.error != null) {
      const error = record.error as { message?: unknown };
      throw new McpError(
        'protocol',
        typeof error.message === 'string' ? error.message : 'MCP error',
      );
    }
    return { json, sessionId: nextSession };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onAbort);
  }
}

function resultOf(json: unknown): Record<string, unknown> {
  const record = typeof json === 'object' && json !== null ? (json as Record<string, unknown>) : {};
  return typeof record.result === 'object' && record.result !== null
    ? (record.result as Record<string, unknown>)
    : {};
}

/** initialize + notifications/initialized + tools/list (streamable HTTP). */
export async function mcpHandshake(
  endpoint: string,
  token: string,
  signal?: AbortSignal,
): Promise<McpHandshake> {
  const init = await postRpc(
    endpoint,
    token,
    '',
    {
      id: 1,
      method: 'initialize',
      params: {
        capabilities: {},
        clientInfo: { name: 'HWPanel', version: '0.1.0' },
        protocolVersion: '2024-11-05',
      },
    },
    20_000,
    signal,
  );
  const initResult = resultOf(init.json);
  const serverInfo = initResult.serverInfo as { name?: unknown } | undefined;
  const protocolVersion =
    typeof initResult.protocolVersion === 'string' ? initResult.protocolVersion : '';
  const sessionId = init.sessionId;

  await postRpc(
    endpoint,
    token,
    sessionId,
    { method: 'notifications/initialized' },
    20_000,
    signal,
  );

  const list = await postRpc(
    endpoint,
    token,
    sessionId,
    {
      id: 2,
      method: 'tools/list',
      params: {},
    },
    20_000,
    signal,
  );
  const listResult = resultOf(list.json);
  const rawTools = Array.isArray(listResult.tools) ? listResult.tools : [];
  const tools: AiToolDefinition[] = [];
  for (const raw of rawTools) {
    if (typeof raw !== 'object' || raw === null) {
      continue;
    }
    const tool = raw as { name?: unknown; description?: unknown; inputSchema?: unknown };
    if (typeof tool.name !== 'string' || tool.name.length === 0) {
      continue;
    }
    tools.push({
      description: typeof tool.description === 'string' ? tool.description : '',
      inputSchema:
        typeof tool.inputSchema === 'object' && tool.inputSchema !== null
          ? tool.inputSchema
          : { properties: {}, type: 'object' },
      name: tool.name,
    });
  }

  return {
    protocolVersion,
    serverName: typeof serverInfo?.name === 'string' ? serverInfo.name : '',
    sessionId,
    tools,
  };
}

function textOfContent(content: unknown): string {
  if (!Array.isArray(content)) {
    return '';
  }
  return content
    .map((part) => {
      if (typeof part !== 'object' || part === null) {
        return '';
      }
      const record = part as { text?: unknown; type?: unknown };
      return record.type === 'text' && typeof record.text === 'string' ? record.text : '';
    })
    .filter((text) => text.length > 0)
    .join('\n');
}

export interface McpCallResult {
  text: string;
  sessionId: string;
}

/** Calls one already-allowlisted read-only tool. */
export async function mcpCallTool(
  endpoint: string,
  token: string,
  sessionId: string,
  name: string,
  args: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<McpCallResult> {
  const response = await postRpc(
    endpoint,
    token,
    sessionId,
    {
      id: Date.now(),
      method: 'tools/call',
      params: { arguments: args, name },
    },
    20_000,
    signal,
  );
  const result = resultOf(response.json);
  if (result.isError === true) {
    const text = textOfContent(result.content);
    let message = text;
    try {
      const parsed: unknown = JSON.parse(text);
      if (typeof parsed === 'object' && parsed !== null) {
        const record = parsed as { message?: unknown };
        if (typeof record.message === 'string') {
          message = record.message;
        }
      }
    } catch {
      // Plain-text error; keep it as-is.
    }
    throw new McpError('tool', message.length > 0 ? message : 'tool call failed');
  }
  return {
    sessionId: response.sessionId,
    text: textOfContent(result.content),
  };
}
