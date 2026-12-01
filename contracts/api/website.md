# 契约 · 网站（一期只读）

服务：`/api/v2/websites`（`agent/router/ro_website.go`、`ro_website_ssl.go`）

## 变更

- 2026-11-27 / T12 / 初版，端点已核实，响应字段待回填
- 2026-11-30 / T12 / 对照 1Panel v2.5.1 源码回填字段与请求体，客户端类型收敛为 `src/features/websites/api/types.ts`

## 1. 端点（仅读）

| 标记 | 方法 | 路径 | 请求体 | 响应 |
|---|---|---|---|---|
| ✅ | POST | `/websites/search` | `{ name, order, orderBy, page, pageSize, type, websiteGroupId }` | `{ total, items: WebsiteRes[] }` |
| ✅ | GET | `/websites/list` | — | `WebsiteDTO[]`（一期未使用） |
| ✅ | GET | `/websites/:id` | — | `WebsiteDTO` |
| ✅ | GET | `/websites/domains/:websiteId` | — | `WebsiteDomain[]` |
| ✅ | POST | `/websites/ssl/search` | 分页 | `{ total, items }`（一期未使用） |
| ✅ | GET | `/websites/ssl/website/:websiteId` | — | `WebsiteSSL`；站点无证书时上游报错 |

`search` 的枚举约束（上游 `request.WebsiteSearch`）：
`orderBy ∈ {primary_domain, type, status, createdAt, expire_date, created_at, favorite}`，
`order ∈ {null, ascending, descending}`。客户端固定 `orderBy=primary_domain&order=ascending&pageSize=100`。

**明确禁止调用**：`POST /websites`、`/operate`、`/update`、`/del`、`/batch/*`、`/config/*`、`/https`（写）、`/rewrite/*`（写）、`/dir/*`（写）、`/proxies/*`（写）、`/ssl` 下所有写与申请端点。

> 只读不是"UI 不放入口"就够了：客户端 API 层应当**不存在**这些方法，从代码结构上杜绝。

## 2. 上游字段（v2.5.1，已核对源码）

`WebsiteRes`（列表项，`response/website.go`）：
`id`、`primaryDomain`、`alias`、`remark`、`status`、`type`、`protocol`、`sitePath`、`appName`、
`runtimeName`、`runtimeType`、`sslStatus`、`sslExpireDate`。

`WebsiteDTO`（详情，内嵌 `model.Website`）：
在列表字段之外增加 `proxy`、`proxyType`、`siteDir`、`domains`、`webSiteSSL`。

`WebsiteDomain`（`model.WebsiteDomain`）：`websiteId`、`domain`、`ssl`、`port`。

`WebsiteSSL`（`model.WebsiteSSL`）：`provider`、`startDate`、`expireDate`、`status`。

> 无证书时 `sslExpireDate` 为 Go 零值时间 `0001-01-01T00:00:00Z`，解析层必须视为「未开启 HTTPS」，
> 且**不要**再请求 `/websites/ssl/website/:id`（上游会返回错误）。

## 3. 客户端类型

```ts
export interface WebsiteSummary {
  id: number;
  primaryDomain: string;
  alias: string;
  remark: string;
  status: string;              // Running | Stopped
  type: string;                // deployment | static | proxy | runtime | subsite | stream
  appName: string;
  runtimeName: string;
  runtimeType: string;
  sitePath: string;
  sslExpireDate: string;
  sslDaysLeft: number | null;  // null = 未开启 HTTPS（含零值日期）
}

export interface WebsiteDetail {
  id: number; primaryDomain: string; alias: string; remark: string;
  status: string; type: string; protocol: string;
  sitePath: string; siteDir: string;
  proxy: string; proxyType: string;
  appName: string; runtimeName: string; runtimeType: string;
}

export interface WebsiteDomain { domain: string; port: number; ssl: boolean }

export interface WebsiteSsl {
  provider: string; startDate: string; expireDate: string;
  daysLeft: number | null; status: string;
}
```

## 4. 规则

1. SSL 梯度统一由 `src/core/status` 的 `sslStatus(daysLeft)` 计算：`>30` 绿、`1–30` 琥珀、`已过期` 红、`未开启` 灰。
2. 列表顶部固定提示条（AC-07.1 原文）："当前版本支持网站运行状态与 SSL 证书巡检，配置与建站将在后续版本支持。"
3. 详情页底部固定脚注："如需修改站点配置或续签证书，请前往 1Panel Web 端操作"。
4. 「证书预警数」= 所有站点中 `sslDaysLeft != null && sslDaysLeft <= 30` 的计数，供网站预警筛选与概览最近告警使用。
5. 列表与详情只在页面聚焦且 App 在前台时轮询，间隔跟随「设置 → 概览刷新频率」偏好。

## 5. 验收

AC-07.1：页面不得出现新建、编辑、删除、启停任何入口；DOM/可访问性树里也不得存在这些按钮。
