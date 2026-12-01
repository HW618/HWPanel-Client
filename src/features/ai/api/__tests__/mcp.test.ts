import { McpError, mcpCallTool, mcpHandshake } from '../mcp';

const mockFetch = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = mockFetch as unknown as typeof fetch;
});

function reply(status: number, text: string, sessionId?: string) {
  return {
    headers: { get: (name: string) => (name === 'mcp-session-id' ? (sessionId ?? null) : null) },
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
  };
}

describe('mcpHandshake', () => {
  it('initializes, notifies and lists tools over SSE', async () => {
    mockFetch
      .mockResolvedValueOnce(
        reply(
          200,
          JSON.stringify({
            id: 1,
            jsonrpc: '2.0',
            result: {
              protocolVersion: '2025-03-26',
              serverInfo: { name: '1Panel MCP', version: 'v2.0.0' },
            },
          }),
          'sess-1',
        ),
      )
      .mockResolvedValueOnce(reply(202, ''))
      .mockResolvedValueOnce(
        reply(
          200,
          'event: message\ndata: {"id":2,"jsonrpc":"2.0","result":{"tools":[{"name":"list_nodes","description":"nodes","inputSchema":{"type":"object"}}]}}\n',
        ),
      );

    const handshake = await mcpHandshake('http://panel/mcp', 'token');

    expect(handshake.serverName).toBe('1Panel MCP');
    expect(handshake.protocolVersion).toBe('2025-03-26');
    expect(handshake.sessionId).toBe('sess-1');
    expect(handshake.tools).toEqual([
      { description: 'nodes', inputSchema: { type: 'object' }, name: 'list_nodes' },
    ]);
    const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({ Authorization: 'Bearer token' });
    const [, list] = mockFetch.mock.calls[2] as [string, RequestInit];
    expect(list.headers).toMatchObject({ 'Mcp-Session-Id': 'sess-1' });
  });

  it('rejects an invalid credential', async () => {
    mockFetch.mockResolvedValueOnce(reply(401, ''));
    await expect(mcpHandshake('http://panel/mcp', 'bad')).rejects.toMatchObject({
      kind: 'auth',
    });
  });
});

describe('mcpCallTool', () => {
  it('returns text content', async () => {
    mockFetch.mockResolvedValueOnce(
      reply(
        200,
        JSON.stringify({
          id: 3,
          jsonrpc: '2.0',
          result: { content: [{ text: '{"cpu":1}', type: 'text' }] },
        }),
        'sess-2',
      ),
    );

    const result = await mcpCallTool('http://panel/mcp', 't', 'sess-1', 'get_dashboard_info', {});
    expect(result).toEqual({ sessionId: 'sess-2', text: '{"cpu":1}' });
  });

  it('throws the tool error message on isError', async () => {
    mockFetch.mockResolvedValueOnce(
      reply(
        200,
        JSON.stringify({
          id: 4,
          jsonrpc: '2.0',
          result: {
            content: [{ text: '{"code":"MCP_FORBIDDEN","message":"denied"}', type: 'text' }],
            isError: true,
          },
        }),
      ),
    );

    const failing = mcpCallTool('http://panel/mcp', 't', '', 'list_websites', {});
    await expect(failing).rejects.toBeInstanceOf(McpError);
    await expect(failing).rejects.toEqual(
      expect.objectContaining({ kind: 'tool', message: 'denied' }),
    );
  });
});
