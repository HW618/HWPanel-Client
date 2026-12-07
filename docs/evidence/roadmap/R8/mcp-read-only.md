# R8 · MCP / 模型只读取证

- 环境：1Panel `v2.5.1`，Ubuntu 24.04 arm64（OrbStack 一次性实例），管理员
- 时间：2026-12-02
- 脱敏：未记录面板 Key、MCP Token、Cookie；主机名/IP 以占位值表示

## 1. 管理端点需要会话

API-Key 直接请求：

```
GET /api/v2/core/mcp/status
→ {"code":401,"message":"用户未登录","errorCode":"MCP_UNAUTHENTICATED","data":null}
```

用户名密码登录（Cookie + `X-CSRF-Token`）后同一端点返回 200。因此客户端：

- MCP 状态卡片只在密码会话下读取；
- API-Key 服务器显示「需要用户名密码登录」，仍允许直接填写 MCP 地址与凭据。

## 2. `/core/mcp/status`（安装前）

```json
{
  "runtimeType": "docker",
  "dockerImage": "1panel/mcp-server:v2.0.0",
  "containerName": "1panel-mcp",
  "imageId": "",
  "enabled": false,
  "installed": false,
  "status": "not_installed",
  "ready": false,
  "reason": "MCP Docker image is unavailable locally; load it or install the selected version",
  "adapterVersion": "",
  "contractVersion": 5,
  "protocol": "streamable-http",
  "internalEndpoint": "http://127.0.0.1:18081/mcp",
  "endpoint": "http://<panel>:<port>/mcp",
  "canManageService": true,
  "installing": false
}
```

安装 `1panel/mcp-server:v2.0.0` 后：`installed=true`、`enabled=true`、`status=running`、
`ready=true`、`reason=""`，`endpoint` 形如 `http://<panel>:<port>/mcp`。

`/core/mcp/settings` 返回运行时配置：

```json
{"runtimeType":"docker","dockerImage":"1panel/mcp-server:v2.0.0","enabled":true,
 "listenPort":18081,"externalUrl":"","revision":1,"accessPolicy":"inherit","allowedIPs":[]}
```

`/core/mcp/nodes` 返回 `[{"id":"local","name":"local","status":"Healthy","isLocal":true}]`。

## 3. `/core/mcp/catalog`

`contractVersion: 5`，`tools[]` 每项含 `toolId / name / description / inputSchema /
readOnly / risk / operations[] / policyHash`。v2.5.1 实际工具（20 个）：

| 类型 | toolId |
|---|---|
| 只读 | `list_nodes` `get_system_info` `get_dashboard_info` `list_websites` `get_website` `list_website_domains` `get_website_https` `list_ssls` `get_ssl_metadata` `list_installed_apps` `get_installed_app` `list_app_versions` `list_databases` `list_mysql_instances` `get_mysql_status` |
| 写入 | `create_website` `create_ssl` `install_mysql` `install_openresty` `create_database` |

服务未运行时 `catalog` 返回 `503 MCP_CATALOG_UNAVAILABLE`。

**没有 `bind_ssl`**（也没有计划任务、清理、SSH 工具）。R9 的「首次绑定证书」在该版本
没有对应 MCP 工具，`create_ssl` 只是创建证书，不能替代绑定；R9 因此不发布，
`/ai/write/[actionId]` 保持禁用。

2026-12-02 复核 `1panel/mcp-server:v2.0.1` 镜像（`mcp-1panel` 二进制）：
工具名仍只有 `get_website_https` / `create_ssl` / `list_ssls`，没有 `bind_ssl`
或任何 HTTPS 写入工具。升级镜像也不能解锁 R9；需等待上游 MCP 提供绑定能力后重新取证。

## 4. MCP 传输（`/mcp`，streamable HTTP）

请求头：

```
Authorization: Bearer <MCP 凭据>
Content-Type: application/json
Accept: application/json, text/event-stream
```

`initialize`：

```json
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{
  "capabilities":{},"clientInfo":{"name":"HWPanel","version":"0.1.0"},
  "protocolVersion":"2024-11-05"}}
```

响应（HTTP 200，JSON）：

```json
{"jsonrpc":"2.0","id":1,"result":{
  "capabilities":{"tools":{"listChanged":false}},
  "protocolVersion":"2025-03-26",
  "serverInfo":{"name":"1Panel MCP","version":"v2.0.0"}}}
```

- 实测服务端协商出 `2025-03-26`；客户端按响应回填，不假定版本。
- `notifications/initialized` 返回 202 无 body。
- 实测未返回 `Mcp-Session-Id`；客户端仍兼容该响应头并在后续请求回传。

`tools/list` 只返回**该凭据被授权**的工具（本次 4 个）：

```json
{"jsonrpc":"2.0","id":2,"result":{"tools":[
  {"name":"list_nodes","description":"…","inputSchema":{...},
   "outputSchema":{...},"annotations":{"readOnlyHint":true}},
  ...
]}}
```

`tools/call`：

```json
{"jsonrpc":"2.0","id":3,"method":"tools/call",
 "params":{"name":"get_dashboard_info","arguments":{}}}
```

```json
{"jsonrpc":"2.0","id":3,"result":{
  "content":[{"type":"text","text":"{\"invocationId\":\"…\",\"nodeId\":\"local\",\"result\":{…}}"}],
  "structuredContent":{"invocationId":"…","nodeId":"local","result":{…}}}}
```

未授权工具（凭据只含 3 个工具时调用 `list_websites`）：

```json
{"jsonrpc":"2.0","id":4,"result":{
  "content":[{"type":"text","text":"{\"code\":\"MCP_FORBIDDEN\",\"message\":\"This credential or its owner cannot perform this operation\",\"invocationId\":\"…\"}"}],
  "isError":true}}
```

- 客户端把 `isError:true` 转成工具失败，正文只取 `message`；不展示 invocationId。
- HTTP 401/403 视为凭据失效，引导重新填写。

## 5. 模型连接（客户端侧）

模型是兼容 Chat Completions 的外部服务，不经过面板。请求：

```
POST <baseUrl>/chat/completions
Authorization: Bearer <模型 Key>
{"model":"<id>","messages":[…],"tools":[…],"tool_choice":"auto","max_tokens":800,
 "temperature":0.2,"stream":false}
```

响应取 `choices[0].message.content` 与 `tool_calls[]`。本切片不验证具体厂商；
401/403 → 鉴权失败，429 → 限流，其他非 2xx → 返回异常。

## 6. 安全与边界（实现约束）

- 只读工具白名单：上表 15 个只读 toolId；服务端授权与客户端白名单必须同时通过。
- 模型 Key、MCP Token 只进 SecureStore；面板凭据不参与模型请求。
- 首次外发前必须确认接收方、模型、发送范围与脱敏预览；取消不发请求。
- 每轮最多 4 次模型调用、60 秒、工具输出合计 12,000 字符；进入后台停止发起新调用。
- 审计只记工具、实例、确认方式、结果；不记参数、输出、Key、Token、私钥或日志正文。
- 不创建 MCP 凭据：App 只使用 owner 在面板创建并粘贴的凭据。
