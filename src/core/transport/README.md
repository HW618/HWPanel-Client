# core/transport

面板传输层，封装本地原生 Expo Module（`modules/hwp-transport`）与协议头策略：

- **HTTP（`request`）**：由原生 `URLSession`（iOS）/ `OkHttp`（Android）执行，JS 侧负责每服务器独立的 `CookieJar`、`X-CSRF-Token`、API-Key 签名头与 `EntranceCode`。每次请求携带本次连接的 `allowSelfSigned`，严格按 `host:port` 放宽，不引入全局信任。
- **WebSocket（`openWebSocket`）**：Android 侧显式解析 `ws://` / `wss://` 为 OkHttp `HttpUrl`，双端按本次连接传入的 `allowSelfSigned` 构造严格限定该连接 `host:port` 的 TLS 策略，**不读写共享 `HwpTrustStore`**，避免多连接/并发实例间串扰。
- **SSE 日志流（`openLogStream`）**：通过双端原生 `openEventStream` / `closeEventStream` / `onSseEvent` 连续读取（iOS `URLSessionDataDelegate` + UTF-8 分块解码，Android OkHttp 流式读取），**不使用全局 `fetch` 或 `EventSource`**。响应头阶段即校验 HTTP 2xx 状态与 `Content-Type: text/event-stream`，复用每连接认证头与 `host:port` TLS 策略，支持 `AbortSignal` / 迭代退出立即取消并清理底层连接与监听。
