/** AI read-only (contracts/api/ai.md). */

export type AiRole = 'system' | 'user' | 'assistant' | 'tool';

export interface AiToolCall {
  id: string;
  name: string;
  /** JSON string as returned by the model. */
  arguments: string;
}

export interface AiMessage {
  role: AiRole;
  content: string;
  tool_call_id?: string;
  tool_calls?: AiToolCall[];
}

export interface AiToolDefinition {
  name: string;
  description: string;
  inputSchema: unknown;
}

export interface AiReply {
  content: string;
  toolCalls: AiToolCall[];
}

export interface McpConnection {
  endpoint: string;
  token: string;
  sessionId?: string;
}

export interface McpHandshake {
  serverName: string;
  protocolVersion: string;
  sessionId: string;
  tools: AiToolDefinition[];
}

export type AiToolState = 'read-only' | 'success' | 'failed';

export interface AiToolExecution {
  name: string;
  arguments: string;
  state: AiToolState;
  error?: string;
}

export interface AgentAnswer {
  text: string;
  toolExecutions: AiToolExecution[];
  truncated: boolean;
}
