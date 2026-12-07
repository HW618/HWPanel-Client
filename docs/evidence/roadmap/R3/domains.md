# R3 · 域名管理 取证

- 环境同 [`website-operate.md`](./website-operate.md)。站点 `id = 4`，主域名 `r3-check.local`。

## 1. 读取

```
GET /websites/domains/4
```

```json
{
  "code": 200,
  "message": "",
  "data": [
    {
      "id": 4,
      "createdAt": "2026-12-01T22:32:19+08:00",
      "updatedAt": "2026-12-01T22:32:19+08:00",
      "websiteId": 4,
      "domain": "r3-check.local",
      "ssl": false,
      "port": 80
    }
  ]
}
```

## 2. 追加

```
POST /websites/domains
{
  "websiteID": 4,
  "domains": [
    { "allowFirewall": false, "domain": "www.r3-check.local", "port": 80, "ssl": false }
  ]
}
```

成功返回新域名行：

```json
{ "code": 200, "message": "", "data": [{ "id": 5, "domain": "www.r3-check.local", "port": 80, "ssl": false, "websiteId": 4 }] }
```

回读 `GET /websites/domains/4` 出现 `id = 5`。

## 3. 删除

```
POST /websites/domains/del
{"id":5}
```

成功：`data: null`；回读只剩 `id = 4`。

## 4. 失败

| 场景 | 包络 |
| --- | --- |
| 重复域名（同站主域名再追加） | `code: 500`，`"Internal server error: The domain name is already used by the website [r3-check.local]"` |
| 缺少 `websiteID` / `domains` | `code: 400` 参数校验 |
| 缺少 `id` 删除 | `code: 400` 参数校验 |

## 5. 客户端保护

- 主域名与「最后一个域名」由客户端锁定：面板本身允许删除，因此必须在前端阻止。
- 追加前用列表主域名 + 附加域名 + 当前域名行做全局重复校验；面板错误中的
  `already used` 也映射为重复域名文案。
- 证书覆盖卡只用 `GET /websites/:id/https` 返回的证书 `domains`，不发额外请求。
