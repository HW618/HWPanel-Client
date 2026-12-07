# R8 · 证书申请取证

- 环境：1Panel `v2.5.1`，Ubuntu 24.04 arm64（OrbStack 一次性实例），管理员
- 时间：2026-12-02
- 脱敏：未记录面板 Key、ACME 账号邮箱/私钥；域名使用保留后缀 `.invalid`

## 1. ACME 账号

```
POST /api/v2/websites/acme/search {"page":1,"pageSize":10}
→ {"code":200,"data":{"total":1,"items":[{"id":1,"type":"letsencrypt",
   "keyType":"RSA2048", ...}]}}
```

空请求体返回 `code: 400`（要求 `page`/`pageSize`）。客户端固定
`{page:1,pageSize:100}`，只保留 `id/type/keyType`。

## 2. 创建 HTTP-01 证书

```
POST /api/v2/websites/ssl
{"primaryDomain":"cert-apply-probe.invalid","provider":"http",
 "acmeAccountId":1,"keyType":"RSA2048","autoRenew":true}
→ {"code":200,"data":{"id":3,"primaryDomain":"cert-apply-probe.invalid",
   "provider":"http","acmeAccountId":1,"autoRenew":true,"keyType":"RSA2048", ...}}
```

- 请求未带 `apply` 字段，但 `Create` 落库后仍自动异步调用 `ObtainSSL`
  （源码 `agent/app/service/website_ssl.go` `Create` 末尾 goroutine；
  `provider = dnsManual` 除外）。
- 响应回显创建行并带 `id`。

## 3. 异步签发与终态

创建后立即 `GET /api/v2/websites/ssl/3`：

```json
{"code":200,"data":{"id":3,"status":"applyError","expireDate":"2026-12-02T22:21:47+08:00",
 "message":"acme: error: 400 ... rejectedIdentifier ... does not end with a valid public suffix (TLD)",
 "privateKey":"","pem":"","domains":"","startDate":"0001-01-01T00:00:00Z"}}
```

- 状态序列：`init` → `applying` → `ready` | `applyError`。
- 失败原因在 `message`；`.invalid` 域名在 ACME 下单阶段即被拒绝，验证了错误回填。
- 客户端只轮询原证书 `id`，200 仅代表受理；`ready` 后再回读 `expireDate`。

## 4. 清理

`POST /websites/ssl/del {"ids":[3]}` → `{"code":200,"message":"success"}`；
再次搜索 `total: 0`。删除端点仅用于清理取证数据，客户端不调用。
