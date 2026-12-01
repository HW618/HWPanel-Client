# R3 · 证书中心与续签 取证

- 环境同 [`website-operate.md`](./website-operate.md)。

## 1. 列表

```
POST /websites/ssl/search
{"page":1,"pageSize":20,"domain":"","orderBy":"expire_date","order":"ascending"}
```

响应 `data = { total, items }`。单张证书（截取）：

```json
{
  "id": 2,
  "primaryDomain": "r3-check.local",
  "domains": "r3-check.local",
  "provider": "manual",
  "organization": "r3-check.local",
  "type": "r3-check.local",
  "status": "ready",
  "autoRenew": false,
  "startDate": "2026-12-01T14:32:53Z",
  "expireDate": "2026-12-03T14:32:53Z",
  "message": ""
}
```

**安全发现**：该接口同时返回 `privateKey` 与 `pem` 明文。客户端解析层采用白名单，
只保留上表字段，**私钥/证书链一律丢弃**，不得进入 UI、日志或 query cache（有单测）。

## 2. 单张证书

```
GET /websites/ssl/2
```

字段与列表相同；同样包含 `privateKey`/`pem`，解析层同样丢弃。

站点证书端点 `GET /websites/ssl/website/:websiteId` 在站点未开启 HTTPS 时返回
`code: 500`、`"record not found"`，客户端只在 `sslDaysLeft != null` 时调用。

## 3. 续签（受理）

```
POST /websites/ssl/obtain
{"ID":2}
```

- 对 `provider = "manual"` 的证书返回 `code: 500`、`"record not found"`（无 ACME 记录），
  说明该端点只适用于面板申请的证书。
- 无 ACME 账号/未配置 DNS 或 HTTP-01 时无法在本实例取得真实签发成功样例；
  客户端按「请求已受理 → 轮询原证书 → 结果待确认/已确认」实现，
  状态机有单测覆盖。
- 受理成功只显示「请求已受理，正在签发（不是成功）」；轮询对象固定为原证书 id。
- 轮询到 `status = ready` 且 `expireDate` 变化才算「已确认」；超时/未变化保持
  「结果待确认」，提供「查询原证书」，不自动确认、不重复提交。

## 4. 清理

证据证书与站点已删除（`POST /websites/ssl/del {"IDs":[2]}`、
`POST /websites/del {"id":4,…}`），读回列表仅剩原有 `demo.local`，证书数为 0。
