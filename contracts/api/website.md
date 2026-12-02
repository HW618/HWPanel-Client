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
- 查询、上传和删除 PEM 证书；
- 对面板允许自动续签的证书切换自动续签。

不提供 Nginx/OpenResty 规则编辑、DNS 申请、主从推送或任意文件浏览。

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

1. 创建、编辑、启停、删除、上传证书和切换续签均为写操作，按钮必须展示 Loading 并防重复提交。
2. 删除网站与删除证书必须经 `useDangerConfirm()`。
3. 编辑表单不提供官方 `WebsiteUpdate` 不支持的名称修改；基础域名、备注、分组之外的高级配置留在 1Panel Web。
4. 列表、详情与管理页分别覆盖 Loading、空态、错误和刷新状态。
