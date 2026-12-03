# R2 · 新建反向代理站 取证

- 日期：2026-12-01
- 面板：1Panel **v2.5.1**（arm64，Ubuntu 24.04，OrbStack 虚拟机，非公网）
- 鉴权：API-Key 模式（`1Panel-Token` / `1Panel-Timestamp` / `1Panel-Signature-Version: v1`）
- 账号角色：管理员 API Key。**403「已有凭据无此权限」样例仍缺**（没有第二个最小权限账号），
  与 `docs/evidence/roadmap/R1/permission.md` 同一限制。
- 所有请求经 `http://<test-panel>/api/v2`，面板 HTTP 始终 200，业务结果看包络 `code`。
- 已脱敏：Key、入口、主机地址不写入本文件。

## 1. 默认站点组

创建站点必须带 `webSiteGroupID`；v2.5.1 拒绝 `0`。分组接口：

```
POST /groups/search
{"type":"website"}
```

响应（核实）：

```json
{
  "code": 200,
  "message": "",
  "data": [
    { "id": 1, "name": "Default", "type": "website", "isDefault": true }
  ]
}
```

客户端取 `isDefault == true` 的第一个分组，否则取第一个；两者都没有时按失败处理，
**不硬编码 1**。

## 2. 创建反向代理站

```
POST /websites
{
  "IPV6": false,
  "alias": "r2-check.local",
  "appType": "new",
  "domains": [
    { "allowFirewall": false, "domain": "r2-check.local", "port": 80, "ssl": false }
  ],
  "enableSSL": false,
  "proxy": "http://127.0.0.1:8080",
  "proxyType": "tcp",
  "remark": "R2 evidence",
  "type": "proxy",
  "webSiteGroupID": 1
}
```

成功响应：

```json
{ "code": 200, "message": "success", "data": null }
```

要点：

- `alias` 必须与主域名一致（本期表单只有一个主域名）。
- `domains[0].port` 固定 80，`ssl: false`；R2 创建请求体不绑定证书。R3 起客户端可在
  创建成功后立即复用 `POST /websites/:id/https` 绑定所选证书（绑定响应见 R3/https.md）；
  绑定失败时站点仍存在，客户端显示部分成功并引导前往站点详情。
- 成功响应**不返回站点 id**。必须用 `POST /websites/search` 按 `primaryDomain` 回读：

```
POST /websites/search
{"page":1,"pageSize":20,"type":"","name":"r2-check.local",
 "orderBy":"primary_domain","order":"ascending","websiteGroupId":0}
```

回读命中（核实）：`id = 3`、`type = "proxy"`、`status = "Running"`、
`sitePath = "/opt/1panel/www/sites/r2-check.local"`、`sslDaysLeft` 视零值日期为 `null`。

`GET /websites/3` 回读：`proxy = "http://127.0.0.1:8080"`、`webSiteGroupId = 1`、
`domains[0] = { domain: "r2-check.local", port: 80, ssl: false }`。

## 3. 失败响应

| 场景 | 请求 | 包络 | 客户端分类 |
| --- | --- | --- | --- |
| 重复域名 | 同域再建一次 | `code: 500`, `"Internal server error: Alias already exists"` | `aliasExists` |
| 域名格式非法 | `alias`/`domain` = `bad domain` | `code: 500`, `"Internal server error: Invalid domain format: bad domain"` | `domainInvalid` |
| 缺少必填 | `/websites/search` 不带 `orderBy`/`order` | `code: 400`, `"Bad request: Key: 'WebsiteSearch.OrderBy' … required"` | 参数错误 |
| 记录不存在 | `GET /websites/nope` | `code: 500`, `"Internal server error: record not found"` | 业务错误 |
| Key 错误 | 任意端点 + 错误签名 | `code: 401`, `"API 接口密钥错误"` | `auth` |

> 403/权限包络、超时、并发旧值未能在本实例取得。客户端按 `PanelErrorKind` 透传，
> 不把 `500` 一律当作“成功未确认”。

## 4. 副作用与清理

- 创建后站点立即出现在列表中，OpenResty 已 reload；只影响新站点。
- 证据站点用 `POST /websites/del {"id":3,"deleteApp":false,"deleteBackup":true}` 删除，
  回读列表只剩原有 `demo.local`。删除端点属于测试清理，**未进入客户端 API 层**。
