import { ModelRequestError, chatCompletion } from '../model';

const mockFetch = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = mockFetch as unknown as typeof fetch;
});

function response(status: number, body: unknown) {
  return {
    json: async () => body,
    ok: status >= 200 && status < 300,
    status,
  };
}

describe('chatCompletion', () => {
  it('parses text and tool calls', async () => {
    mockFetch.mockResolvedValueOnce(
      response(200, {
        choices: [
          {
            message: {
              content: 'ok',
              tool_calls: [
                {
                  function: { arguments: '{"a":1}', name: 'list_nodes' },
                  id: 'c1',
                  type: 'function',
                },
              ],
            },
          },
        ],
      }),
    );

    const reply = await chatCompletion({
      apiKey: 'key',
      baseUrl: 'https://model.example/v1/',
      messages: [{ content: 'hi', role: 'user' }],
      modelId: 'm1',
    });

    expect(reply).toEqual({
      content: 'ok',
      toolCalls: [{ arguments: '{"a":1}', id: 'c1', name: 'list_nodes' }],
    });
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://model.example/v1/chat/completions');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer key' });
  });

  it('sends tools in function-calling shape', async () => {
    mockFetch.mockResolvedValueOnce(response(200, { choices: [{ message: { content: 'x' } }] }));

    await chatCompletion({
      apiKey: 'key',
      baseUrl: 'https://model.example/v1',
      messages: [{ content: 'hi', role: 'user' }],
      modelId: 'm1',
      tools: [{ description: 'd', inputSchema: { type: 'object' }, name: 'list_nodes' }],
    });

    const body = JSON.parse((mockFetch.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(body.tools).toEqual([
      {
        function: { description: 'd', name: 'list_nodes', parameters: { type: 'object' } },
        type: 'function',
      },
    ]);
  });

  it('classifies 401, network and malformed responses', async () => {
    mockFetch.mockResolvedValueOnce(response(401, {}));
    await expect(
      chatCompletion({ apiKey: '', baseUrl: 'https://m/v1', messages: [], modelId: 'm' }),
    ).rejects.toMatchObject({ kind: 'auth' });

    mockFetch.mockRejectedValueOnce(new TypeError('failed to fetch'));
    await expect(
      chatCompletion({ apiKey: '', baseUrl: 'https://m/v1', messages: [], modelId: 'm' }),
    ).rejects.toMatchObject({ kind: 'network' });

    mockFetch.mockResolvedValueOnce(response(200, { choices: [] }));
    await expect(
      chatCompletion({ apiKey: '', baseUrl: 'https://m/v1', messages: [], modelId: 'm' }),
    ).rejects.toBeInstanceOf(ModelRequestError);
  });
});
