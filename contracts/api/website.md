# 契约 · 网站与证书管理

服务：`/api/v2`，前端来源为 1Panel v2.5.1
`frontend/src/api/modules/website.ts`，后端来源为
`agent/router/ro_website.go`、`ro_website_ssl.go` 与
`agent/app/dto/request/website.go`、`website_ssl.go`。

## 1. 范围

移动端提供网站概览、基础详情，以及独立的网站与证书管理页。管理页支持：

- 查询网站和网站分组；
- 创建静态网站和反向代理；
- 修改域名、备注、分组和收藏状态；
- 启动、停止和删除网站；
- 查询、新增、修改、启停和删除反向代理规则；
- 查询、上传和删除 PEM 证书；
- 使用面板已有 ACME 账号申请 HTTP-01 证书；
- 对面板允许自动续签的证书切换自动续签。

不提供 Nginx/OpenResty 原始规则编辑、DNS-01 申请、DNS 账号管理、主从推送或任意文件浏览。

## 2. 端点

| 标记 | 方法 | 路径 | 请求体 | 响应 |
|---|---|---|---|---|
| ✅ | POST | `/websites/search` | `{ name, order, orderBy, page, pageSize, type, websiteGroupId }` | `{ total, items: WebsiteRes[] }` |
| ✅ | POST | `/groups/search` | `{ type: 'website' }` | `WebsiteGroup[]` |
| ✅ | GET | `/websites/:id` | — | `WebsiteDTO` |
| ✅ | GET | `/websites/domains/:websiteId` | — | `WebsiteDomain[]` |
| ✅ | POST | `/websites` | `request.WebsiteCreate` | `null` |
| ✅ | POST | `/websites/update` | `request.WebsiteUpdate` | `null` |
| ✅ | POST | `/websites/operate` | `{ id, operate: 'start' \| 'stop' }` | `null` |
| ✅ | POST | `/websites/del` | `{ id, deleteApp, deleteBackup, deleteDB, forceDelete }` | `null` |
| ✅ | POST | `/websites/ssl/search` | 分页与域名筛选 | `{ total, items: WebsiteSSL[] }` |
| ✅ | GET | `/websites/ssl/website/:websiteId` | — | `WebsiteSSL`；站点无证书时上游报错 |
| ✅ | POST | `/websites/ssl/upload` | `request.WebsiteSSLUpload` | `null` |
| ✅ | POST | `/websites/ssl/update` | `request.WebsiteSSLUpdate` | `null` |
| ✅ | POST | `/websites/ssl/del` | `{ ids: number[] }` | `null` |
| ✅ | POST | `/websites/acme/search` | `{ page, pageSize }` | `{ total, items: AcmeAccount[] }` |
| ✅ | POST | `/websites/ssl` | `request.WebsiteSSLCreate` | 创建的证书记录（异步签发） |
| ✅ | POST | `/websites/proxies` | `{ id: websiteId }` | `WebsiteProxyConfig[]` |
| ✅ | POST | `/websites/proxies/update` | `request.WebsiteProxyConfig` | `null` |
| ✅ | POST | `/websites/proxies/status` | `{ id, name, status: 'enable' \| 'disable' }` | `null` |
| ✅ | POST | `/websites/proxies/delete` | `{ id, name }` | `null` |

## 3. 关键请求约定

`WebsiteCreate` 的客户端最小集合：

```json
{
  "type": "static",
  "alias": "blog",
  "remark": "",
  "appType": "installed",
  "appID": 0,
  "appInstallID": 0,
  "webSiteGroupID": 2,
  "domains": [{ "domain": "blog.example.com", "port": 80, "ssl": false }],
  "port": 80,
  "proxy": "",
  "proxyType": "tcp",
  "taskID": "<client-generated UUID>",
  "IPV6": false,
  "createDb": false,
  "enableSSL": false,
  "websiteSSLID": 0
}
```

`WebsiteUpdate` 只提交基础字段：

```json
{
  "id": 4,
  "primaryDomain": "blog.example.com",
  "remark": "",
  "webSiteGroupID": 2,
  "expireDate": "",
  "IPV6": false,
  "favorite": true
}
```

编辑时必须保留 `WebsiteDTO.webSiteGroupId` 与 `favorite`，不能因重新提交基础信息清除面板状态。

`WebsiteSSLUpload` 的粘贴上传不接收域名。主域名由证书内容解析：

```json
{
  "privateKey": "-----BEGIN PRIVATE KEY-----\n...",
  "certificate": "-----BEGIN CERTIFICATE-----\n...",
  "privateKeyPath": "",
  "certificatePath": "",
  "type": "paste",
  "sslID": 0,
  "description": "",
  "pushNode": false,
  "nodes": ""
}
```

`provider` 为 `dnsManual`、`manual` 或 `fromMaster` 的证书不允许在客户端切换自动续签。

### 3.1 反向代理规则

`POST /websites/proxies` 返回站点 `www/sites/<alias>/proxy/*.conf` 的解析结果：

```json
[{
  "id": 4,
  "name": "api",
  "enable": true,
  "match": "/api",
  "modifier": "",
  "proxyPass": "http://127.0.0.1:8080",
  "proxyHost": "$host",
  "cache": false,
  "cacheTime": 0,
  "cacheUnit": "",
  "serverCacheTime": 0,
  "serverCacheUnit": "",
  "sni": false,
  "proxySSLName": "",
  "sslVerify": false,
  "replaces": {},
  "cors": false,
  "allowOrigins": "",
  "allowMethods": "",
  "allowHeaders": "",
  "allowCredentials": false,
  "preflight": false
}]
```

新增/修改统一走 `/websites/proxies/update`，`id` 是**网站 ID**，`operate` 为
`create` 或 `edit`。`name` 同时是配置文件名，创建后不可改名。最小请求体：

```json
{
  "id": 4,
  "operate": "create",
  "enable": true,
  "name": "api",
  "match": "/api",
  "modifier": "",
  "proxyPass": "http://127.0.0.1:8080",
  "proxyHost": "$host",
  "cache": false,
  "cacheTime": 0,
  "cacheUnit": "",
  "serverCacheTime": 0,
  "serverCacheUnit": "",
  "content": "",
  "filePath": "",
  "replaces": {},
  "sni": false,
  "proxySSLName": "",
  "sslVerify": false,
  "cors": false,
  "allowOrigins": "",
  "allowMethods": "",
  "allowHeaders": "",
  "allowCredentials": false,
  "preflight": false
}
```

`edit` 会重写整个 `location` 块（缓存、CORS、SNI、内容替换都会被覆盖），因此客户端
必须把列表响应里的这些字段原样回传；移动端表单只编辑名称、路径、上游和 Host。
创建时 `sni` 按 `proxyPass` 是否 `https://` 自动置位。

`match` 必须以 `/` 开头；`proxyPass` 必须是完整的 `http(s)://host[:port]`。启停复用
`/websites/proxies/status`，删除复用 `/websites/proxies/delete`。禁用规则已被重命名为
`.bak`，`operate: "edit"` 会因找不到 `.conf` 失败：需先启用再编辑，删除不受影响。

### 3.2 申请证书

移动端只复用面板已有 ACME 账号做 HTTP-01 申请，不创建 ACME 账号、不管理 DNS 账号：

```json
{
  "primaryDomain": "example.com",
  "otherDomains": "www.example.com",
  "provider": "http",
  "acmeAccountId": 7,
  "autoRenew": true,
  "keyType": "EC256",
  "apply": true,
  "description": "",
  "dnsAccountId": 0,
  "isIP": false
}
```

面板在 `POST /websites/ssl` 返回后异步签发。客户端成功提示必须是「申请已受理」，
不得提示「证书已签发」；申请后刷新证书列表读取真实状态。没有 ACME 账号时引导用户
前往 1Panel Web 端创建，不在移动端伪造账号。

## 4. 响应字段

`WebsiteRes`：

`id`、`primaryDomain`、`alias`、`remark`、`status`、`type`、`favorite`、
`protocol`、`sitePath`、`appName`、`runtimeName`、`runtimeType`、`sslStatus`、
`sslExpireDate`。

`WebsiteDTO` 在此基础上提供 `proxy`、`proxyType`、`siteDir`、`webSiteGroupId`、
`favorite` 与证书详情。

无证书时 `sslExpireDate` 为 Go 零值时间 `0001-01-01T00:00:00Z`，解析层必须视为
「未开启 HTTPS」。

## 5. 交互与安全规则

1. 创建、编辑、启停、删除、上传证书、申请证书、代理规则增删改和切换续签均为写操作，按钮必须展示 Loading 并防重复提交。
2. 删除网站、删除证书和删除代理规则必须经 `useDangerConfirm()`。
3. 编辑表单不提供官方 `WebsiteUpdate` 不支持的名称修改；基础域名、备注、分组之外的高级配置留在 1Panel Web。
4. 列表、详情与管理页分别覆盖 Loading、空态、错误和刷新状态。
