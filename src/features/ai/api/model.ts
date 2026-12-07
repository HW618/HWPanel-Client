import type { AiMessage, AiReply, AiToolCall, AiToolDefinition } from './types';

export type ModelErrorKind = 'auth' | 'rate-limit' | 'network' | 'timeout' | 'bad-response';

export class ModelRequestError extends Error {
  readonly kind: ModelErrorKind;
  readonly status?: number;

  constructor(kind: ModelErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'ModelRequestError';
    this.kind = kind;
    this.status = status;
  }
}

export interface ModelRequest {
  baseUrl: string;
  modelId: string;
  apiKey: string;
  messages: readonly AiMessage[];
  tools?: readonly AiToolDefinition[];
  maxTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

function completionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.length === 0) {
    throw new ModelRequestError('bad-response', 'base url is empty');
  }
  return trimmed.endsWith('/chat/completions') ? trimmed : `${trimmed}/chat/completions`;
}

function contentOf(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .map((part) => {
        if (typeof part === 'object' && part !== null && 'text' in part) {
          const text = (part as { text?: unknown }).text;
          return typeof text === 'string' ? text : '';
        }
        return '';
      })
      .join('');
  }
  return '';
}

function toolCallsOf(value: unknown): AiToolCall[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const calls: AiToolCall[] = [];
  value.forEach((raw, index) => {
    if (typeof raw !== 'object' || raw === null) {
      return;
    }
    const record = raw as { id?: unknown; function?: unknown };
    const fn =
      typeof record.function === 'object' && record.function !== null
        ? (record.function as { name?: unknown; arguments?: unknown })
        : {};
    const name = typeof fn.name === 'string' ? fn.name : '';
    if (name.length === 0) {
      return;
    }
    const args =
      typeof fn.arguments === 'string'
        ? fn.arguments
        : fn.arguments == null
          ? '{}'
          : JSON.stringify(fn.arguments);
    calls.push({
      arguments: args,
      id: typeof record.id === 'string' && record.id.length > 0 ? record.id : `call-${index}`,
      name,
    });
  });
  return calls;
}

/** One OpenAI-compatible Chat Completions round trip. No retry, no logging of keys. */
export async function chatCompletion(request: ModelRequest): Promise<AiReply> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), request.timeoutMs ?? 30_000);
  const onAbort = () => controller.abort();
  request.signal?.addEventListener('abort', onAbort);

  try {
    const body: Record<string, unknown> = {
      max_tokens: request.maxTokens ?? 800,
      messages: request.messages.map((message) => {
        if (message.role === 'tool') {
          return {
            content: message.content,
            role: 'tool',
            tool_call_id: message.tool_call_id ?? '',
          };
        }
        if (message.role === 'assistant' && message.tool_calls != null) {
          return {
            content: message.content,
            role: 'assistant',
            tool_calls: message.tool_calls.map((call) => ({
              function: { arguments: call.arguments, name: call.name },
              id: call.id,
              type: 'function',
            })),
          };
        }
        return { content: message.content, role: message.role };
      }),
      model: request.modelId,
      stream: false,
      temperature: 0.2,
    };
    if (request.tools != null && request.tools.length > 0) {
      body.tools = request.tools.map((tool) => ({
        function: {
          description: tool.description,
          name: tool.name,
          parameters: tool.inputSchema,
        },
        type: 'function',
      }));
      body.tool_choice = 'auto';
    }

    let response: Response;
    try {
      response = await fetch(completionsUrl(request.baseUrl), {
        body: JSON.stringify(body),
        headers: {
          'Content-Type': 'application/json',
          ...(request.apiKey.length > 0 ? { Authorization: `Bearer ${request.apiKey}` } : {}),
        },
        method: 'POST',
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new ModelRequestError('timeout', 'model request aborted');
      }
      throw new ModelRequestError(
        'network',
        error instanceof Error ? error.message : 'network error',
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new ModelRequestError('auth', 'model authentication failed', response.status);
    }
    if (response.status === 429) {
      throw new ModelRequestError('rate-limit', 'model rate limited', response.status);
    }
    if (!response.ok) {
      throw new ModelRequestError(
        'bad-response',
        `model returned ${response.status}`,
        response.status,
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      if (controller.signal.aborted) {
        throw new ModelRequestError('timeout', 'model response aborted');
      }
      throw new ModelRequestError('bad-response', 'model response is not JSON');
    }

    const choices =
      typeof payload === 'object' &&
      payload !== null &&
      Array.isArray((payload as { choices?: unknown }).choices)
        ? ((payload as { choices: unknown[] }).choices ?? [])
        : [];
    const first = choices[0];
    if (typeof first !== 'object' || first === null) {
      throw new ModelRequestError('bad-response', 'model returned no choices');
    }
    const message =
      typeof (first as { message?: unknown }).message === 'object' &&
      (first as { message?: unknown }).message !== null
        ? (first as { message: { content?: unknown; tool_calls?: unknown } }).message
        : {};

    return {
      content: contentOf(message.content),
      toolCalls: toolCallsOf(message.tool_calls),
    };
  } finally {
    clearTimeout(timeout);
    request.signal?.removeEventListener('abort', onAbort);
  }
}
