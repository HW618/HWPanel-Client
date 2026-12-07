# 契约 · AI 只读（模型 + MCP）

服务：Core `/api/v2/core/mcp/**`、MCP 传输 `/mcp`、外部 Chat Completions。

## 变更

- 2026-12-02 / R8 / 初版：v2.5.1 实机安装 MCP 服务、创建一次只读凭据，验证
  `initialize / tools/list / tools/call` 与未授权工具；确认 v2.5.1 **没有** `bind_ssl`

## 1. MCP 管理端点（只读）

| 标记 | 方法 | 路径 | 用途 | 鉴权 |
|---|---|---|---|---|
| ✅ | GET | `/core/mcp/status` | 服务安装/运行状态与 endpoint | 密码会话 |
| ✅ | GET | `/core/mcp/settings` | 运行时配置（端口、镜像、revision） | 密码会话 |
| ✅ | GET | `/core/mcp/nodes` | 节点列表 | 密码会话 |
| ✅ | GET | `/core/mcp/catalog` | 工具目录与 `policyHash` | 密码会话 |

- API-Key 请求上述端点返回 `401 MCP_UNAUTHENTICATED`（HTTP 200）。客户端据此提示
  「需要用户名密码登录」，不误报为会话过期。
- 服务未运行：`GET /core/mcp/catalog` → `503 MCP_CATALOG_UNAVAILABLE`。
- **不调用**：`service/install|operate|logs`、`settings` 写入、`credentials/*`、
  `website/*`、`invocations/*`。App 不自建 MCP 凭据。

```ts
interface PanelMcpStatus {
  enabled: boolean; installed: boolean; ready: boolean; installing: boolean;
  status: string; reason: string; endpoint: string; protocol: string;
  dockerImage: string; containerName: string;
}
```

## 2. MCP 传输（`/mcp`，streamable HTTP）

请求：`Authorization: Bearer <MCP 凭据>`、`Content-Type: application/json`、
`Accept: application/json, text/event-stream`。

1. `initialize`（`protocolVersion: "2024-11-05"`）→ 服务端实测协商 `2025-03-26`；
   响应可能不带 `Mcp-Session-Id`，带则后续请求回传。
2. `notifications/initialized` → 202 无 body。
3. `tools/list` → 只返回该凭据被授权的工具（`name / description / inputSchema /
   annotations.readOnlyHint`）。
4. `tools/call` → `result.content[].text`（JSON 字符串）与 `structuredContent`；
   `result.isError === true` 表示工具失败，正文形如 `{"code":"MCP_FORBIDDEN","message":…}`。
5. HTTP 401/403 → 凭据失效；网络失败 → 不可达；两者都不自动重试。

SSE 响应按 `data:` 行取最后一条 JSON-RPC；普通 JSON 响应直接解析。

## 3. 客户端工具允许清单（只读）

`list_nodes`、`get_system_info`、`get_dashboard_info`、`list_websites`、`get_website`、
`list_website_domains`、`get_website_https`、`list_ssls`、`get_ssl_metadata`、
`list_installed_apps`、`get_installed_app`、`list_app_versions`、`list_databases`、
`list_mysql_instances`、`get_mysql_status`。

服务端授权与客户端白名单必须同时通过；未知工具不执行，记一次失败。

## 4. 模型（外部 Chat Completions）

```
POST <baseUrl>/chat/completions   (baseUrl 可含 /v1，也可直接以 /chat/completions 结尾)
Authorization: Bearer <模型 Key>
{ model, messages, tools?, tool_choice: "auto", temperature: 0.2, max_tokens: 800, stream: false }
```

- 响应取 `choices[0].message.content` 与 `tool_calls[]`；空 `choices` 视为异常。
- 401/403 → 鉴权失败；429 → 限流；网络失败 → 不可达；超时 → 超时。不自动重试。
- 模型 Key 只进 SecureStore；不发往面板，也不写审计。

## 5. 运行边界

- 每轮最多 4 次模型调用、总时限 60 秒、工具输出合计 12,000 字符、单次输出截断 8,000。
- 首次外发前确认接收方、模型、发送范围与预览；取消不发请求。
- 进入后台立即中止当前请求，且不再发起新调用。
- 审计只记：时间、工具、类型、实例、确认方式、结果；不记参数/输出/密钥/日志正文。

## 6. R9 未发布

v2.5.1 的 MCP 目录没有 `bind_ssl`（只有 `create_ssl`，语义是创建证书，不能绑定），
计划任务/清理/SSH 也没有 MCP 工具。2026-12-02 复核 `1panel/mcp-server:v2.0.1`
镜像同样没有 `bind_ssl` 或 HTTPS 写入工具。R9 的「首次绑定证书」缺少可验证的
工具与回读路径，因此 `/ai/write/[actionId]` 保持禁用，不实现推测性写入，
也不绕过 MCP 直调面板 API。

2026-12-07 复核 `1Panel-dev/mcp-1panel` 最新 `v2.0.1`（commit `5fdb418`）：
README 已列出 `bind_ssl`，但同 tag 的 Go 源码没有注册该工具，运行时 `tools/list`
也没有；文档与实现不一致，继续以运行时为准。复核步骤与解禁前置条件见
[`docs/evidence/roadmap/R9/bind-ssl-tracking.md`](../../docs/evidence/roadmap/R9/bind-ssl-tracking.md)。
