# R3 · HTTPS 绑定/解绑 取证

- 环境同 [`website-operate.md`](./website-operate.md)。站点 `id = 4`。
- 使用本地自签证书（`CN/SAN = r3-check.local`，有效期 2 天）验证绑定链路，
  未使用 ACME 账号。

## 1. 读取

```
GET /websites/4/https
```

未开启时关键字段：

```json
{ "enable": false, "httpConfig": "", "httpsPort": "443", "SSL": { "id": 0 } }
```

开启后：

```json
{
  "enable": true,
  "httpConfig": "HTTPToHTTPS",
  "httpsPort": "443",
  "SSL": {
    "id": 2,
    "primaryDomain": "r3-check.local",
    "domains": "r3-check.local",
    "provider": "manual",
    "status": "ready",
    "startDate": "2026-12-01T14:32:53Z",
    "expireDate": "2026-12-03T14:32:53Z"
  }
}
```

## 2. 绑定已有证书

```
POST /websites/4/https
{"websiteId":4,"enable":true,"type":"existed","httpConfig":"HTTPToHTTPS","websiteSSLId":2}
```

成功：`data` 为 HTTPS 配置；回读 `GET /websites/4`：`protocol = "HTTPS"`、
`webSiteSSLId = 2`、`httpConfig = "HTTPToHTTPS"`。

### 手工证书（本次取证用）

```
POST /websites/4/https
{
  "websiteId":4,"enable":true,"type":"manual","importType":"paste",
  "httpConfig":"HTTPToHTTPS",
  "certificate":"-----BEGIN CERTIFICATE-----…",
  "privateKey":"-----BEGIN PRIVATE KEY-----…",
  "httpsPorts":[443]
}
```

- 缺少 `importType: "paste"` 时返回 `code: 500`，`"Private key file verification failed"`。
- 成功后生成一张 `provider = "manual"`、`status = "ready"` 的证书。
- 客户端**不实现**手工粘贴证书（已集成在面板）；仅用 `type: "existed"`。

## 3. 关闭 HTTPS

```
POST /websites/4/https
{"websiteId":4,"enable":false,"type":"existed","httpConfig":"HTTPToHTTPS"}
```

成功：`data: null`；回读 `protocol = "HTTP"`、`webSiteSSLId = 0`、`enable = false`。
注意：关闭后 `httpConfig` 仍保留 `"HTTPToHTTPS"`，这是面板行为，客户端不据此判断开关。

## 4. 结论

- 绑定/解绑只影响当前站点；开启会写 `HTTPToHTTPS` 重定向与 TLS 参数。
- 客户端写入后必须回读 `GET /websites/:id/https`：
  `enable === true && certificate.id === 选中证书 id` 才算成功，否则提示「回读未显示目标状态」。
- 绑定前只列出覆盖主域名的证书；无证书时引导去 Web 端申请。
- 403/超时/并发未覆盖；Key 错误 `code: 401`。
