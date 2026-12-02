# 契约 · AI 对话与 1panel-mcp

来源：1Panel v2.5.1 `agent/router/ro_ai.go`、
`frontend/src/api/modules/model-chat.ts`、`frontend/src/api/modules/ai.ts` 与
`1Panel-dev/mcp-1panel`。

## 1. 产品边界

AI 主入口是模型对话窗口。用户可从对话页进入 AI 设置，查看和配置
`1panel-mcp`。其他 MCP 与 Skills 只提供按官方规范后续扩展的说明。

## 2. 模型账户与对话

| 方法 | 路径 | 请求体 | 响应 |
|---|---|---|---|
| POST | `/ai/accounts/search` | `{ page: 1, pageSize: 100, provider: '', textOnly: true, name: '' }` | `{ total, items: AgentAccountInfo[] }` |
| POST | `/ai/accounts/chat` | `{ id, model, messages: [{ role: 'user' \| 'assistant', content }] }` | `text/event-stream` |

`/ai/accounts/chat` 是官方 POST SSE 接口。客户端须与普通面板请求共享 API Key、Cookie、
CSRF、CurrentNode 和单实例 TLS 策略，并解析以下事件来源：

- OpenAI Responses 的 `response.output_text.delta`、reasoning delta、completed/failed；
- Anthropic Messages 的 `content_block_*`、`message_stop`、`message_delta`；
- Gemini GenerateContent 的 candidates/parts；
- OpenAI Chat Completions 兼容的 `choices[].delta`。

用户停止生成时取消原生读取流，不得继续向状态追加增量。

## 3. 1panel-mcp

官方 stdio 配置：

```json
{
  "mcpServers": {
    "1panel-mcp": {
      "command": "mcp-1panel",
      "env": {
        "PANEL_HOST": "https://panel.example.com:8443",
        "PANEL_ACCESS_TOKEN": "<1Panel API Key>"
      }
    }
  }
}
```

当前面板 URL 与 API Key 从服务器记录和 `CredentialVault` 读取。密钥默认隐藏，
完整 JSON 只在用户显式点击复制时于内存中组装。

## 4. 凭据规则

- API Key 不得出现在 URL、普通 KV、日志、错误文案、分析事件或默认可见文本。
- 配置预览使用固定长度掩码，配置输入框使用安全文本模式。
- 复制完整 JSON 是显式敏感操作，只写入系统剪贴板。
