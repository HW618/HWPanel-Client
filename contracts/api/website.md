# 契约 · 网站（只读 + R2/R3/R8 写子集）

服务：`/api/v2/websites`（`agent/router/ro_website.go`、`ro_website_ssl.go`）

## 变更

- 2026-11-27 / T12 / 初版，端点已核实，响应字段待回填
- 2026-11-30 / T12 / 对照 1Panel v2.5.1 源码回填字段与请求体，客户端类型收敛为 `src/features/websites/api/types.ts`
- 2026-12-01 / R2 / 放行最小写子集：`POST /websites`（建反代站）、`POST /websites/proxies/update`（单条规则 edit）、
  `POST /groups/search`（默认站点组）、`POST /websites/proxies`（读规则）。证据见
  `docs/evidence/roadmap/R2/website-create.md`、`proxy-rule.md`。其余写端点仍禁止。
- 2026-12-01 / R3 / 放行单站启停、域名追加/删除、HTTPS 绑定/解绑、证书列表/详情、续签受理。
  证据见 `docs/evidence/roadmap/R3/*.md`。证书接口返回私钥/证书链，解析层必须丢弃。
- 2026-12-02 / R8 / 放行证书申请：`POST /websites/acme/search` 读取 ACME 账号、
  `POST /websites/ssl` 创建 HTTP-01 证书。创建后上游自动异步签发，返回 `id`；
  客户端轮询原证书，200 仅代表受理。证据见 `docs/evidence/roadmap/R8/cert-apply.md`。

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
| 🟢 R3 | POST | `/websites/operate` | `{ id, operate: "start" \| "stop" }` | `data: null`；回读 `status` |
| 🟢 R3 | POST | `/websites/domains` | `{ websiteID, domains: [{ allowFirewall, domain, port, ssl }] }` | 新域名行（数组） |
| 🟢 R3 | POST | `/websites/domains/del` | `{ id }` | `data: null` |
| 🟢 R3 | GET | `/websites/:id/https` | — | `{ enable, httpConfig, httpsPort, SSL }` |
| 🟢 R3 | POST | `/websites/:id/https` | 见 §7.2 | HTTPS 配置或 `null`（关闭时） |
| 🟢 R3 | POST | `/websites/ssl/search` | `{ page, pageSize, domain, orderBy?, order? }` | `{ total, items }`（含私钥，解析层丢弃） |
| 🟢 R3 | GET | `/websites/ssl/:id` | — | 单张证书（同上） |
| 🟢 R3 | POST | `/websites/ssl/obtain` | `{ ID }` | `data: null`，仅表示**受理** |
| 🟢 R8 | POST | `/websites/acme/search` | `{ page, pageSize }` | `{ total, items }`（含 ACME 私钥，解析层丢弃） |
| 🟢 R8 | POST | `/websites/ssl` | 见 §7.4 | 创建行（含 `id`）；随后异步签发 |

`search` 的枚举约束（上游 `request.WebsiteSearch`）：
`orderBy ∈ {primary_domain, type, status, createdAt, expire_date, created_at, favorite}`，
`order ∈ {null, ascending, descending}`。客户端固定 `orderBy=primary_domain&order=ascending&pageSize=100`。
`orderBy`/`order` 均为必填，缺失返回 `code: 400`。

**仍明确禁止调用**：`/update`、`/del`、`/batch/*`、`/config/*`、`/rewrite/*`（写）、
`/dir/*`（写）、`/proxies` 的 `add`/`delete`、`/ssl` 的更新/上传/导入/推送/删除端点。
R2/R3/R8 只放行表中标 🟢 的端点及 `operate: "edit"`。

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

/** R3：带面板 id 的域名行。 */
export interface WebsiteDomainEntry { id: number; domain: string; port: number; ssl: boolean }

/** R3：证书摘要；不含 privateKey / pem。 */
export interface CertificateSummary {
  id: number; primaryDomain: string; domains: string[];
  provider: string; organization: string; type: string;
  status: string; startDate: string; expireDate: string;
  daysLeft: number | null; autoRenew: boolean; description: string;
}

export interface HttpsConfig {
  enable: boolean; httpConfig: string; httpsPort: string;
  certificateId: number; certificate: CertificateSummary | null;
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
R2 起该条按切片放宽：列表允许「新建反向代理站」与证书 Tab；详情允许代理规则编辑、域名管理、
单站启停、绑定/解绑 HTTPS、进入证书详情续签；删除站点、证书申请与域名编辑仍不得出现入口。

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
- 创建请求体固定 `enableSSL:false`；表单可选一张已覆盖主域名的证书，创建成功后
  立即调用 §7.2 的绑定接口补绑定。绑定失败时站点已存在，客户端显示部分成功并提供
  「前往站点」，不得重复创建或报告整体失败。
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

## 7. R3 写子集

### 7.1 单站启停

- `POST /websites/operate { id, operate: "start" | "stop" }`；只影响当前站点。
- 写入后 `GET /websites/:id` 回读 `status`（`Running` / `Stopped`），不一致提示回读未更新。
- 停用/启用为高危操作，必须经 `useDangerConfirm()`。

### 7.2 域名与 HTTPS

- 追加：`POST /websites/domains { websiteID, domains: [{ allowFirewall: false, domain, port: 80, ssl: false }] }`；
  删除：`POST /websites/domains/del { id }`。删除后回读域名列表。
- 主域名与最后一个域名由客户端保护；面板不阻止删除。
- 绑定：`POST /websites/:id/https { websiteId, enable: true, type: "existed", websiteSSLId, httpConfig: "HTTPToHTTPS" }`。
- 解绑：`POST /websites/:id/https { websiteId, enable: false, type: "existed", httpConfig: "HTTPToHTTPS" }`。
- 两者写入后回读 `GET /websites/:id/https`；`enable` 与 `SSL.id` 必须与目标一致。
- 关闭后面板仍保留 `httpConfig`，不能据此判断 HTTPS 开关；以 `enable`/`SSL.id` 为准。

### 7.3 证书

- 列表/详情只保留 `id/primaryDomain/domains/provider/organization/type/status/startDate/expireDate/autoRenew/description`；
  **`privateKey` 与 `pem` 必须丢弃**（解析白名单 + 单测），不得进入日志/缓存。
- `GET /websites/ssl/website/:id` 只在站点 `sslDaysLeft != null` 时调用；无证书时上游报错。
- 续签 `POST /websites/ssl/obtain { ID }` 成功仅表示受理：
  `idle → accepted → issuing → pending|confirmed|failed`；轮询固定原证书 id，
  `status = ready` 且 `expireDate` 变化才「已确认」，超时保持「结果待确认」并可手动重查。
- 证书详情可对「覆盖域名且尚未绑定该证书」的站点发起绑定，复用 §7.2 的
  `POST /websites/:id/https`；写入后同样回读 `enable` 与 `SSL.id`。
- 申请见 §7.4；上传、导入、删除与手工粘贴私钥仍不提供。

### 7.4 申请证书

- `POST /websites/acme/search { page: 1, pageSize: 100 }` 返回面板 ACME 账号：
  只用 `id`、`type`、`keyType`；`privateKey`/EAB 等字段必须丢弃，不进日志/缓存。
  账号列表为空时不提交申请，引导用户前往 1Panel Web 端创建 ACME 账号。
- `POST /websites/ssl` 请求体（v2.5.1 `request.WebsiteSSLCreate`）：

```json
{
  "primaryDomain": "example.com",
  "provider": "http",
  "acmeAccountId": 1,
  "keyType": "RSA2048",
  "autoRenew": true
}
```

  `apply` 字段在 v2.5.1 的实现中被忽略：`Create` 落库后立即在 goroutine 中调用
  `ObtainSSL`，除非 `provider = "dnsManual"`。HTTP-01 不支持泛域名。
- 响应是回显的创建行，含 `id`，`status` 初始为 `init`，随后变为 `applying`，
  终态为 `ready` 或 `applyError`（失败原因在 `message`）。
- 客户端拿到 `id` 后跳转证书详情并轮询 `GET /websites/ssl/:id`；提交成功只显示
  「请求已受理」，不得显示签发成功。超时停止轮询并保留「查询原证书」。
- 缺少 OpenResty 等签发前置条件时，上游在异步阶段回写 `applyError`；客户端展示
  `message` 并保留重试入口，不臆测成功。
