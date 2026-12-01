# 契约 · 网站（只读 + R2 写子集）

服务：`/api/v2/websites`（`agent/router/ro_website.go`、`ro_website_ssl.go`）

## 变更

- 2026-11-27 / T12 / 初版，端点已核实，响应字段待回填
- 2026-11-30 / T12 / 对照 1Panel v2.5.1 源码回填字段与请求体，客户端类型收敛为 `src/features/websites/api/types.ts`
- 2026-12-01 / R2 / 放行最小写子集：`POST /websites`（建反代站）、`POST /websites/proxies/update`（单条规则 edit）、
  `POST /groups/search`（默认站点组）、`POST /websites/proxies`（读规则）。证据见
  `docs/evidence/roadmap/R2/website-create.md`、`proxy-rule.md`。其余写端点仍禁止。

## 1. 端点

| 标记 | 方法 | 路径 | 请求体 | 响应 |
|---|---|---|---|---|
| ✅ | POST | `/websites/search` | `{ name, order, orderBy, page, pageSize, type, websiteGroupId }` | `{ total, items: WebsiteRes[] }` |
| ✅ | GET | `/websites/list` | — | `WebsiteDTO[]`（一期未使用） |
| ✅ | GET | `/websites/:id` | — | `WebsiteDTO` |
| ✅ | GET | `/websites/domains/:websiteId` | — | `WebsiteDomain[]` |
| ✅ | POST | `/websites/ssl/search` | 分页 | `{ total, items }`（一期未使用） |
| ✅ | GET | `/websites/ssl/website/:websiteId` | — | `WebsiteSSL`；站点无证书时上游报错 |
| 🟢 R2 | POST | `/groups/search` | `{ type: "website" }` | `{ id, name, type, isDefault }[]` |
| 🟢 R2 | POST | `/websites` | 见 §6.1 | `data: null`（不返回 id，必须按域名回读） |
| 🟢 R2 | POST | `/websites/proxies` | `{ id }` | `ProxyRule[]`；静态站为 `null`/空数组 |
| 🟢 R2 | POST | `/websites/proxies/update` | 见 §6.2 | `data: null` |

`search` 的枚举约束（上游 `request.WebsiteSearch`）：
`orderBy ∈ {primary_domain, type, status, createdAt, expire_date, created_at, favorite}`，
`order ∈ {null, ascending, descending}`。客户端固定 `orderBy=primary_domain&order=ascending&pageSize=100`。
`orderBy`/`order` 均为必填，缺失返回 `code: 400`。

**仍明确禁止调用**：`/operate`、`/update`、`/del`、`/batch/*`、`/config/*`、`/https`（写）、
`/rewrite/*`（写）、`/dir/*`（写）、`/proxies` 的 `add`/`delete`、`/ssl` 下所有写与申请端点。
R2 只放行表中标 🟢 的四个端点及 `operate: "edit"`。

## 2. 上游字段（v2.5.1，已核对源码 + 实测）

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

/** R2：`POST /websites/proxies` 的一项。 */
export interface ProxyRule {
  name: string; modifier: string; match: string;
  proxyPass: string; proxyHost: string; proxySSLName: string;
  filePath: string; content: string;
  enable: boolean; cache: boolean; cacheTime: number;
  sni: boolean; sslVerify: boolean; cors: boolean;
  replaces: Record<string, string> | null;
}

/** R2：新建反向代理站的表单输入（证书固定不绑定）。 */
export interface WebsiteCreateInput {
  primaryDomain: string; remark: string;
  protocol: 'http' | 'https'; upstreamHost: string; upstreamPort: number;
}
```

## 4. 规则

1. SSL 梯度统一由 `src/core/status` 的 `sslStatus(daysLeft)` 计算：`>30` 绿、`1–30` 琥珀、`已过期` 红、`未开启` 灰。
2. 列表顶部固定提示条（R2）："支持新建反向代理站与修改代理规则；证书绑定/续签与域名管理将在后续版本提供。"
3. 详情页底部固定脚注："证书绑定/续签与域名管理请前往 1Panel Web 端操作"。
4. 「证书预警数」= 所有站点中 `sslDaysLeft != null && sslDaysLeft <= 30` 的计数，供网站预警筛选与概览最近告警使用。
5. 列表与详情只在页面聚焦且 App 在前台时轮询，间隔跟随「设置 → 概览刷新频率」偏好。

## 5. 验收

AC-07.1（一期）：页面不得出现新建、编辑、删除、启停任何入口；DOM/可访问性树里也不得存在这些按钮。
R2 起该条按切片放宽：列表只允许「新建反向代理站」；详情只允许进入代理规则编辑；
删除、启停、证书续签、域名增删仍不得出现入口。

## 6. R2 写子集

### 6.1 `POST /websites`

```jsonc
{
  "IPV6": false,
  "alias": "<primaryDomain>",
  "appType": "new",
  "domains": [{ "allowFirewall": false, "domain": "<primaryDomain>", "port": 80, "ssl": false }],
  "enableSSL": false,
  "proxy": "http(s)://host:port",
  "proxyType": "tcp",
  "remark": "≤30 字符",
  "type": "proxy",
  "webSiteGroupID": 1
}
```

- `webSiteGroupID` 必填且不能为 0；先 `POST /groups/search {type:"website"}` 取默认组。
- 成功返回 `data: null`；随后按 `primaryDomain` 调 `/websites/search` 回读 id。
- 失败文案按关键字分类：`Alias already exists` → 重复域名；`Invalid domain format` → 域名格式。

### 6.2 `POST /websites/proxies/update`

- 必须整条提交：从 `/websites/proxies` 读到的 `content`/`filePath`/`name` 等原样回传，
  只改 `match` 与 `proxyPass`，`operate` 固定 `"edit"`。
- 保存后必须再次 `POST /websites/proxies` 回读；`match`/`proxyPass` 不一致时提示「已被他人修改」。
- 只开放简单规则：`cache`/`cors`/`sni`/`sslVerify` 为 false、`replaces` 为 null，且 `content`
  不含 `rewrite`/`sub_filter`/`auth_basic`/`limit_*`/`return`/`if (` 等高级指令；否则只读。
- 新建站点默认生成 `name: "root"`、`match: "/"` 的规则；静态站的规则列表为空。

### 6.3 写入通用约束

- 单飞行中的写请求（`useWebsiteWrites` 的 in-flight ref），按钮 Loading 防抖。
- 失败不关闭表单；按包络分类文案，不显示「保存成功」。
- 写操作不跨实例复用缓存；切换实例后重新查询。
