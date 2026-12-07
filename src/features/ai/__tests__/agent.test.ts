// i18n-allow-cjk-file -- fixtures use Chinese question text.
import { appendAudit } from '../audit';
import { AgentError, filterAllowedTools, runReadOnlyAgent } from '../lib/agent';

import { mcpCallTool } from '../api/mcp';
import { chatCompletion, ModelRequestError } from '../api/model';

jest.mock('../api/model', () => ({
  ...jest.requireActual('../api/model'),
  chatCompletion: jest.fn(),
}));

jest.mock('../api/mcp', () => ({
  ...jest.requireActual('../api/mcp'),
  mcpCallTool: jest.fn(),
}));

jest.mock('../audit', () => ({
  appendAudit: jest.fn(),
}));

const mockChat = chatCompletion as jest.Mock;
const mockCall = mcpCallTool as jest.Mock;
const mockAudit = appendAudit as jest.Mock;

const model = { baseUrl: 'https://model.example/v1', modelId: 'm1' };
const instance = { id: 'srv-1', name: 'Test panel' };
const tool = {
  description: 'dashboard',
  inputSchema: { properties: {}, type: 'object' },
  name: 'get_dashboard_info',
};

function answer(content: string, toolCalls: unknown[] = []) {
  return { content, toolCalls };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAudit.mockResolvedValue(undefined);
});

describe('runReadOnlyAgent', () => {
  it('answers without tools when MCP is not configured', async () => {
    mockChat.mockResolvedValueOnce(answer('负载正常'));

    const result = await runReadOnlyAgent({
      apiKey: 'key',
      instance,
      model,
      question: '负载高吗',
    });

    expect(result.text).toBe('负载正常');
    expect(result.toolExecutions).toEqual([]);
    expect(mockCall).not.toHaveBeenCalled();
  });

  it('does not answer when already stopped', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      runReadOnlyAgent({
        apiKey: 'key',
        instance,
        model,
        question: '负载高吗',
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(mockChat).not.toHaveBeenCalled();
  });

  it('discards partial output when stopped during a tool call', async () => {
    const controller = new AbortController();
    mockChat.mockResolvedValueOnce(
      answer('', [{ arguments: '{}', id: 'c1', name: 'get_dashboard_info' }]),
    );
    mockCall.mockImplementation(async () => {
      controller.abort();
      throw new Error('aborted');
    });

    await expect(
      runReadOnlyAgent({
        apiKey: 'key',
        instance,
        mcp: { endpoint: 'http://panel/mcp', sessionId: 's1', token: 't', tools: [tool] },
        model,
        question: '负载高吗',
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('executes one allow-listed tool and feeds the result back', async () => {
    mockChat
      .mockResolvedValueOnce(
        answer('', [{ arguments: '{}', id: 'c1', name: 'get_dashboard_info' }]),
      )
      .mockResolvedValueOnce(answer('CPU 1%'));
    mockCall.mockResolvedValue({ sessionId: 's2', text: '{"cpu":1}' });

    const result = await runReadOnlyAgent({
      apiKey: 'key',
      instance,
      mcp: { endpoint: 'http://panel/mcp', sessionId: 's1', token: 't', tools: [tool] },
      model,
      question: '负载高吗',
    });

    expect(mockCall).toHaveBeenCalledWith(
      'http://panel/mcp',
      't',
      's1',
      'get_dashboard_info',
      {},
      undefined,
    );
    expect(result.text).toBe('CPU 1%');
    expect(result.toolExecutions).toEqual([
      { arguments: '{}', name: 'get_dashboard_info', state: 'success' },
    ]);
    expect(result.sessionId).toBe('s2');
    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'read', result: 'success', tool: 'get_dashboard_info' }),
    );
  });

  it('refuses a tool outside the client allow-list', async () => {
    mockChat
      .mockResolvedValueOnce(answer('', [{ arguments: '{}', id: 'c1', name: 'create_website' }]))
      .mockResolvedValueOnce(answer('不能执行写入'));

    const result = await runReadOnlyAgent({
      apiKey: 'key',
      instance,
      mcp: {
        endpoint: 'http://panel/mcp',
        sessionId: 's1',
        token: 't',
        tools: [{ description: 'write', inputSchema: {}, name: 'create_website' }],
      },
      model,
      question: '建一个站',
    });

    expect(mockCall).not.toHaveBeenCalled();
    expect(result.toolExecutions[0]).toEqual({
      arguments: '{}',
      name: 'create_website',
      state: 'failed',
    });
    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({ result: 'failed', tool: 'create_website' }),
    );
  });

  it('stops after the round limit and marks the answer truncated', async () => {
    mockChat.mockResolvedValue(
      answer('', [{ arguments: '{}', id: 'c1', name: 'get_dashboard_info' }]),
    );
    mockCall.mockResolvedValue({ sessionId: 's1', text: '{}' });

    const result = await runReadOnlyAgent({
      apiKey: 'key',
      instance,
      mcp: { endpoint: 'http://panel/mcp', sessionId: 's1', token: 't', tools: [tool] },
      model,
      question: 'loop',
    });

    expect(mockChat).toHaveBeenCalledTimes(4);
    expect(result.truncated).toBe(true);
  });

  it('surfaces an invalid MCP credential', async () => {
    const { McpError } = jest.requireActual('../api/mcp') as typeof import('../api/mcp');
    mockChat.mockResolvedValueOnce(
      answer('', [{ arguments: '{}', id: 'c1', name: 'get_dashboard_info' }]),
    );
    mockCall.mockRejectedValue(new McpError('auth', 'rejected'));

    await expect(
      runReadOnlyAgent({
        apiKey: 'key',
        instance,
        mcp: { endpoint: 'http://panel/mcp', sessionId: 's1', token: 't', tools: [tool] },
        model,
        question: 'q',
      }),
    ).rejects.toEqual(expect.objectContaining({ kind: 'mcp' }));
  });

  it('maps model failures to an AgentError', async () => {
    mockChat.mockRejectedValue(new ModelRequestError('auth', 'bad key', 401));

    await expect(
      runReadOnlyAgent({ apiKey: 'key', instance, model, question: 'q' }),
    ).rejects.toBeInstanceOf(AgentError);
  });
});

describe('filterAllowedTools', () => {
  it('keeps only read-only allow-listed names', () => {
    expect(
      filterAllowedTools([
        tool,
        { description: 'write', inputSchema: {}, name: 'create_website' },
      ]).map((item) => item.name),
    ).toEqual([tool.name]);
  });
});
