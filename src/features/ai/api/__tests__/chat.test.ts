import type { PanelSession } from '@/core/auth/PanelSession';

import { parseChatAccounts, streamChatReply } from '../chat';

function sessionWithEvents(events: readonly string[]) {
  return {
    openLogStream: jest.fn(async () => {
      async function* stream() {
        for (const event of events) {
          yield event;
        }
      }
      return stream();
    }),
  } as unknown as PanelSession;
}

async function collectReply(events: readonly string[]) {
  const chunks: string[] = [];
  const controller = new AbortController();
  await streamChatReply(sessionWithEvents(events), {
    accountId: 7,
    messages: [{ content: 'hello', role: 'user' }],
    model: 'gpt-test',
    onDelta: (text) => chunks.push(text),
    signal: controller.signal,
  });
  return chunks.join('');
}

describe('AI chat contracts', () => {
  it('reads account and text model options from the official account search response', () => {
    expect(
      parseChatAccounts({
        items: [
          {
            apiType: 'openai-completions',
            id: 7,
            models: [
              { id: 'gpt-test', name: 'GPT Test' },
              { id: '', name: 'ignored' },
            ],
            name: 'OpenAI',
            providerName: 'OpenAI',
          },
          { id: 0, name: 'ignored' },
        ],
      }),
    ).toEqual([
      {
        apiType: 'openai-completions',
        id: 7,
        models: [{ id: 'gpt-test', name: 'GPT Test' }],
        name: 'OpenAI',
        providerName: 'OpenAI',
      },
    ]);
  });

  it('returns an empty list for malformed payloads', () => {
    expect(parseChatAccounts(null)).toEqual([]);
    expect(parseChatAccounts({ items: 'invalid' })).toEqual([]);
  });

  it('streams official provider deltas until a terminal event', async () => {
    await expect(
      collectReply([
        JSON.stringify({ delta: 'Hel', type: 'response.output_text.delta' }),
        JSON.stringify({ delta: 'lo', type: 'response.output_text.delta' }),
        JSON.stringify({ type: 'response.completed' }),
      ]),
    ).resolves.toBe('Hello');
  });

  it.each([
    [
      [{ type: 'response.incomplete', response: { incomplete_details: { reason: 'max_tokens' } } }],
      'output-limit',
    ],
    [[{ candidates: [{ finishReason: 'SAFETY' }], promptFeedback: {} }], 'filtered'],
    [[{ delta: { stop_reason: 'length' }, type: 'message_delta' }], 'output-limit'],
    [[{ response: { error: { message: 'upstream failed' } }, type: 'response.failed' }], 'failed'],
  ])('maps terminal provider errors to a chat error code', async (events, code) => {
    await expect(collectReply(events.map((event) => JSON.stringify(event)))).rejects.toEqual(
      expect.objectContaining({ code }),
    );
  });

  it('rejects an unexpectedly closed stream instead of presenting a partial reply as complete', async () => {
    await expect(
      collectReply([JSON.stringify({ delta: 'partial', type: 'response.output_text.delta' })]),
    ).rejects.toMatchObject({ code: 'interrupted' });
  });
});
