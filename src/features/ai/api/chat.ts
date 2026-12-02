import type { PanelSession } from '@/core/auth/PanelSession';
import { PanelRequestError } from '@/core/errors/PanelRequestError';

export interface ChatModel {
  id: string;
  name: string;
}

export interface ChatAccount {
  id: number;
  name: string;
  providerName: string;
  apiType: string;
  models: ChatModel[];
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type ChatStreamErrorCode =
  'failed' | 'filtered' | 'incomplete' | 'interrupted' | 'output-limit';

export class ChatStreamError extends Error {
  constructor(
    readonly code: ChatStreamErrorCode,
    message: string = code,
  ) {
    super(message);
    this.name = 'ChatStreamError';
  }
}

export const AI_CHAT_QUERY_KEY = (serverId: string) =>
  [serverId, 'ai', 'chat', 'accounts'] as const;

function recordOf(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function parseChatAccounts(payload: unknown): ChatAccount[] {
  const items = recordOf(payload).items;
  if (!Array.isArray(items)) {
    return [];
  }
  return items.flatMap((raw) => {
    const item = recordOf(raw);
    const id = typeof item.id === 'number' && Number.isFinite(item.id) ? item.id : 0;
    const name = textOf(item.name) || textOf(item.providerName);
    if (id <= 0 || name.length === 0) {
      return [];
    }
    const models = Array.isArray(item.models)
      ? item.models.flatMap((modelRaw) => {
          const model = recordOf(modelRaw);
          const modelId = textOf(model.id);
          return modelId.length > 0 ? [{ id: modelId, name: textOf(model.name) || modelId }] : [];
        })
      : [];
    return [
      {
        apiType: textOf(item.apiType),
        id,
        models,
        name,
        providerName: textOf(item.providerName),
      },
    ];
  });
}

export async function fetchChatAccounts(session: PanelSession): Promise<ChatAccount[]> {
  const outcome = await session.request<unknown>({
    body: {
      name: '',
      page: 1,
      pageSize: 100,
      provider: '',
      textOnly: true,
    },
    method: 'POST',
    path: '/ai/accounts/search',
  });
  if (!outcome.ok) {
    throw new PanelRequestError(outcome.error);
  }
  return parseChatAccounts(outcome.data);
}

function contentFromEvent(event: Record<string, unknown>): { reasoning: string; text: string } {
  if (event.type === 'response.output_text.delta' || event.type === 'response.refusal.delta') {
    return { reasoning: '', text: textOf(event.delta) };
  }
  if (
    event.type === 'response.reasoning_summary_text.delta' ||
    event.type === 'response.reasoning_text.delta'
  ) {
    return { reasoning: textOf(event.delta), text: '' };
  }
  if (event.type === 'content_block_start') {
    const block = recordOf(event.content_block);
    return { reasoning: textOf(block.thinking), text: textOf(block.text) };
  }
  if (event.type === 'content_block_delta') {
    const delta = recordOf(event.delta);
    return { reasoning: textOf(delta.thinking), text: textOf(delta.text) };
  }
  const choices = Array.isArray(event.choices) ? event.choices : [];
  const delta = recordOf(recordOf(choices[0]).delta);
  const candidates = Array.isArray(event.candidates) ? event.candidates : [];
  const parts = recordOf(candidates[0]).content;
  const geminiParts = Array.isArray(recordOf(parts).parts)
    ? (recordOf(parts).parts as unknown[])
    : [];
  const geminiText = geminiParts
    .map((part) => {
      const value = recordOf(part);
      return value.thought === true ? '' : textOf(value.text);
    })
    .join('');
  const geminiReasoning = geminiParts
    .map((part) => {
      const value = recordOf(part);
      return value.thought === true ? textOf(value.text) : '';
    })
    .join('');
  return {
    reasoning: textOf(delta.reasoning_content) || textOf(delta.reasoning) || geminiReasoning,
    text: textOf(delta.content) || textOf(delta.refusal) || geminiText,
  };
}

const OUTPUT_LIMIT_REASONS = new Set(['max_output_tokens', 'MAX_TOKENS', 'length', 'max_tokens']);
const FILTERED_REASONS = new Set([
  'content_filter',
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
]);
const SUCCESSFUL_STOP_REASONS = new Set(['end_turn', 'stop_sequence', 'refusal']);

function incompleteError(reason: string): ChatStreamError {
  if (OUTPUT_LIMIT_REASONS.has(reason)) {
    return new ChatStreamError('output-limit', reason);
  }
  if (FILTERED_REASONS.has(reason)) {
    return new ChatStreamError('filtered', reason);
  }
  return new ChatStreamError('incomplete', reason);
}

function errorMessageOf(value: unknown): string {
  const error = recordOf(value);
  return textOf(error.message);
}

/**
 * Official POST SSE chat endpoint. The native stream keeps the same API-key,
 * cookie, CSRF and per-host TLS policy as other panel requests.
 */
export async function streamChatReply(
  session: PanelSession,
  input: {
    accountId: number;
    model: string;
    messages: readonly ChatMessage[];
    signal: AbortSignal;
    onDelta: (text: string) => void;
  },
): Promise<void> {
  const stream = await session.openLogStream({
    body: {
      id: input.accountId,
      messages: input.messages,
      model: input.model,
    },
    method: 'POST',
    path: '/ai/accounts/chat',
    signal: input.signal,
  });

  let completed = false;
  for await (const raw of stream) {
    if (raw.trim() === '[DONE]') {
      completed = true;
      return;
    }
    let event: Record<string, unknown>;
    try {
      event = recordOf(JSON.parse(raw) as unknown);
    } catch {
      throw new ChatStreamError('interrupted');
    }
    if (event.error != null) {
      throw new ChatStreamError('failed', errorMessageOf(event.error));
    }
    if (event.type === 'response.completed' || event.type === 'message_stop') {
      completed = true;
      return;
    }
    if (event.type === 'response.failed') {
      const response = recordOf(event.response);
      throw new ChatStreamError('failed', errorMessageOf(response.error));
    }
    if (event.type === 'response.incomplete') {
      const response = recordOf(event.response);
      const details = recordOf(response.incomplete_details);
      throw incompleteError(textOf(details.reason));
    }
    if (event.type === 'message_delta') {
      const stopReason = textOf(recordOf(event.delta).stop_reason);
      if (stopReason.length > 0 && !SUCCESSFUL_STOP_REASONS.has(stopReason)) {
        throw incompleteError(stopReason);
      }
    }
    const { text } = contentFromEvent(event);
    if (text.length > 0) {
      input.onDelta(text);
    }

    const candidates = Array.isArray(event.candidates) ? event.candidates : [];
    const candidate = recordOf(candidates[0]);
    const finishReason = textOf(candidate.finishReason);
    if (finishReason.length > 0) {
      if (finishReason !== 'STOP') {
        throw incompleteError(finishReason);
      }
      completed = true;
      return;
    }
    const promptFeedback = recordOf(event.promptFeedback);
    const blockReason = textOf(promptFeedback.blockReason);
    if (blockReason.length > 0) {
      throw incompleteError(blockReason);
    }
    const choices = Array.isArray(event.choices) ? event.choices : [];
    const finishChoicesReason = textOf(recordOf(choices[0]).finish_reason);
    if (finishChoicesReason.length > 0 && finishChoicesReason !== 'stop') {
      throw incompleteError(finishChoicesReason);
    }
    if (finishChoicesReason === 'stop') {
      completed = true;
    }
  }
  if (!completed && !input.signal.aborted) {
    throw new ChatStreamError('interrupted');
  }
}
