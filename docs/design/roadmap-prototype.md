# HWPanel 二期路线图原型（M1–M5）· 页面与实现规格

- **版本**：v1.2 · 2026-12-02
- **主原型**：[preview.html](./preview.html)（OpenDesign 项目 `hwpanel-mvp`）。[功能页面](./preview-roadmap.html)由主原型复用。
- **依据**：`docs/roadmap.md`、`docs/prd.md`、`contracts/README.md`
- **定位**：产品评审 + 开发对照稿。不是发布承诺，也不是接口事实来源；接口仍以 `contracts/**` 为准。

---

## 0. 这份文档怎么用

1. **先看第 3 节页面表**，确认每个功能的入口、路由与返回关系。
2. **做某个切片时只看对应里程碑章节**：字段、校验、状态、文案、接口标记都在该章。
3. **任何标 🟡/⬜ 的字段或端点，不得直接写进已发布逻辑**。先按 `contracts/README.md` 的流程，在获准测试面板取证、回填契约，再实现。
4. **原型中的演示态**（页面顶部「演示」胶囊）不是产品功能，只用于评审空态/错误态；实现时由真实数据驱动。
5. 原型里的「AI 助手」「新建任务」「新建网站」等文案，当前被 `src/core/scope/policy.json` 禁止。**对应切片必须先更新路由契约与范围策略**，同次验证“本切片允许、其他里程碑仍禁止”。

---

## 1. 范围

### 1.1 本次覆盖

| 里程碑 | 能力 | 原型页面 |
| --- | --- | --- |
| M1 | 网站建站、证书绑定/续签、代理规则、域名、单站启停 | 网站、站点详情、域名管理、新建反代站、代理规则、证书详情 |
| M2 | 统一日志入口：面板操作/登录、Core/Agent、主机、SSH 登录、网站错误/访问 | 日志中心、站点日志、日志状态样例 |
| M3 | 只改周期、分类型任务内容、单次执行报告、失败告警直达 | 计划任务、编辑调度、任务内容表单、执行报告 |
| M4 | 清理扫描/预览/确认/复扫；SSH 服务与 Fail2ban 名单 | 工具箱、清理确认、清理结果、SSH 设置、Fail2ban |
| M5 | 只读 AI 问答、模型/MCP 配置、首次外发说明、写入试点、审计 | AI 助手、模型与 MCP、写入确认、AI 审计 |
| 入口 | 概览「快捷入口」标题栏固定「全部功能」；底栏/快捷卡只是捷径 | 概览、全部功能、全部面板、设置、底栏设置 |

### 1.2 明确不做

- 主机终端、容器 Exec、交互命令行；不通过计划任务或 AI 提供临时命令执行器。
- 文件管理/只读文件浏览、任意路径浏览。
- 新建容器、新建 Compose、私有仓库、主从、推送、小组件、多语言、v1 兼容。
- M1 不做：DNS 账号管理、私钥导出、整份 Nginx 配置编辑、批量修改、全局重载。
- 清理候选以当前节点扫描返回的可删除项为准，见 8.1。
- M5 写入只试点一个动作（首次绑证），不用于换证，不直调 API 绕过 MCP。

### 1.3 一期基线

主原型保留概览、应用商店、容器与设置的页面及底栏。快捷入口、底栏任务和全部功能共用同一套功能页面与会话状态。

一期 `contracts/api/website.md` 明确禁止网站写端点；二期不是绕过契约，而是按 `contracts/README.md` 流程先改契约、再改 `src/core/scope/policy.json`，并在同一 PR 同步 PRD、路由、测试和回滚说明。

---

## 2. 全局设计语言

- **令牌**：颜色、间距、圆角、字号、阴影、动效只来自 `docs/design/tokens.json` 与 `src/core/theme`。原型 CSS 变量与 `color.semantic.{light,dark}`、`spacing`、`radius`、`typography`、`motion` 对齐。
- **布局**：390×844 逻辑视口；页面左右 16px，卡片间距 12px，卡片圆角 22px；底部安全区 34px。底栏 2–5 项，毛玻璃，选中项主色 + 5px 圆点。
- **状态**：
  - Loading：与真实卡片同尺寸的骨架/局部占位，不整屏白屏转圈。
  - Content：下拉刷新；轮询静默更新，不重置滚动位置。
  - Empty：线性图标 + 具体原因 + 可选主操作。
  - Error：区分网络、TLS、401 会话、IP 白名单、权限不足、版本不支持、原因未知。
  - Submitting：按钮 Loading + 禁用重复提交；高危确认中禁用取消。
- **写操作**：所有按钮 Loading 防抖；高危操作走 `useDangerConfirm()`；删除/停用/清理/写入必须展示目标与影响。
- **凭据**：只进 SecureStore；日志、审计、上报前过 `redact()`；不展示 `status/panelCode/堆栈`。
- **实例隔离**：切换实例后，网站、证书、日志按当前实例重新加载；不得残留上一台实例的日志或缓存。切到离线实例时显示该实例能力/采集状态，不沿用上一台数据。

### 2.1 组件映射

| 原型元素 | 一期组件 | 备注 |
| --- | --- | --- |
| 卡片、表单卡、分组卡 | `Card` | 圆角/阴影/内边距用令牌 |
| 状态胶囊 | `StatusChip` | 成功/警告/危险/中性；SSL 用统一阈值 |
| 站点/任务/证书筛选 | `FilterChipRail` | 横向滚动，不换行 |
| 站点/证书切换 | `SegmentedControl` / `tabRail` | 站点页用下划线 Tab；详情页用分段 |
| 日志区 | `LogStreamBox` | 深色底、等宽、Tail、向上加载、复制 |
| 表单输入 | RN `TextInput` + 字段容器 | 错误态红边 + 具体错误文案 |
| 底部操作 | 固定底栏 + `Button` | 主按钮 Loading |
| 高危确认 | `DangerConfirmDialog` | 复选框默认不勾选；点遮罩不关闭 |
| 空/错态 | `EmptyState` / `ErrorState` | 文案必须区分原因 |
| AI 气泡 | 新组件（建议 `ChatBubble`） | 工具调用、来源、时间、截断标记 |

---

## 3. 信息架构与路由

### 3.1 原型页面表

| # | 原型 screen id | 建议路由（实现前需入白名单） | 入口 | 底栏 |
| --- | --- | --- | --- | --- |
| 01 | `overview` | `/(tabs)/overview` | 默认 | 固定 |
| 02 | `features` | `/features` | 概览快捷入口栏「全部功能」 | 无 |
| 03 | `servers` | `/servers` | 服务器胶囊 → 管理全部 | 无 |
| 04 | `settings` | `/(tabs)/settings` | 固定 | 固定 |
| 05 | `nav-settings` | `/(tabs)/settings/nav` | 设置 → 底栏与快捷卡 | 无 |
| 06 | `websites` | `/(tabs)/website?tab=sites\|certs` | 全部功能 / 快捷卡 / 可选 Tab | 可选 |
| 07 | `site-detail` | `/(tabs)/website/[siteId]` | 站点卡片 | 无 |
| 08 | `site-domains` | `/(tabs)/website/[siteId]/domains` | 站点详情 → 管理域名 | 无 |
| 09 | `site-create` | `/(tabs)/website/new` | 网站页 `+` / 空态 | 无 |
| 10 | `proxy-rule` | `/(tabs)/website/[siteId]/rules/[ruleIndex]` | 站点详情 → 代理规则 | 无 |
| 11 | `cert-detail` | `/(tabs)/website/certificates/[certId]` | 证书列表 / 站点证书卡 | 无 |
| 12 | `logs` | `/(tabs)/logs` | 全部功能 / 快捷卡 / 可选 Tab | 可选 |
| 13 | `site-logs` | `/(tabs)/website/[siteId]/logs` | 站点详情「站点日志」 | 无 |
| 14 | `log-states` | `/debug/log-states`（仅内部评审） | 日志页演示 | 无 |
| 15 | `tasks` | `/(tabs)/tasks` | 全部功能 / 快捷卡 / 可选 Tab | 可选 |
| 16 | `task-schedule` | `/(tabs)/tasks/[taskId]/schedule` | 任务卡「编辑调度」 | 无 |
| 17 | `task-form` | `/(tabs)/tasks/new` 或 `/(tabs)/tasks/[taskId]/edit` | 新建 / 编辑内容 | 无 |
| 18 | `task-record` | `/(tabs)/tasks/[taskId]/records/[recordId]` | 执行记录 / 概览告警 | 无 |
| 19a | `disk-clean` | 原型页 | 工具箱 → 磁盘清理 | 无 |
| 19 | `toolbox` | `/toolbox` | 全部功能 / 快捷卡 | 可选 |
| 20 | `clean-preview` | `/toolbox/clean/preview` | 工具箱选中后 | 无 |
| 21 | `clean-result` | `/toolbox/clean/result` | 清理完成 | 无 |
| 22 | `ssh` | `/toolbox/ssh` | 工具箱 / 全部功能 | 无 |
| 22a | `fail2ban` | 原型页 | 工具箱 / 全部功能 | 无 |
| 23 | `ai` | `/ai` | 全部功能 / 可选 Tab | 可选 |
| 24 | `ai-settings` | `/ai/settings` | AI 页 / 设置 | 无 |
| 25 | `ai-write` | `/ai/write/[actionId]` | AI 对话中的写入卡 | 无 |
| 26 | `ai-audit` | `/ai/audit` | AI 页 / 设置 | 无 |

> 当前 `src/core/scope/policy.json` 禁止 `/ai`、`/tasks/new`、`/websites/new` 等；实现切片必须同步更新 `contracts/local/routes.md`、`policy.json` 与 `scripts/check-scope.mjs` 的回归用例。

### 3.2 弹层（不算路由）

| id | 类型 | 归属 | 高危 |
| --- | --- | --- | --- |
| `sheet-server-switcher` | BottomSheet | 概览/网站/日志 | 否 |
| `sheet-site-actions` | BottomSheet | 网站卡片 `⋯` | 否 |
| `modal-site-toggle` | CenterDialog | 站点启停 | 是 |
| `modal-create-site-preview` | CenterDialog | 新建站保存前差异 | 否 |
| `modal-rule-preview` | CenterDialog | 规则保存前差异 | 否 |
| `modal-bind-cert` | CenterDialog | 绑定证书 | 是 |
| `modal-delete-domain` | CenterDialog | 删除附加域名 | 是 |
| `modal-task-run` | CenterDialog | 立即执行 | 否 |
| `modal-delete-task` | CenterDialog | 删除任务 | 是 |
| `modal-schedule-preview` | CenterDialog | 只更新周期 | 否 |
| `modal-clean-confirm` | 页面级确认 | 清理 | 是 |
| `sheet-ai-disclosure` | BottomSheet | 首次外发 | 否 |
| `modal-ai-write` | 页面级确认 | AI 写入 | 是 |
| `modal-clear-ai-key` | CenterDialog | 清除模型 Key | 是 |

---

## 4. 数据模型（建议客户端类型）

```ts
type WebsiteType = 'proxy' | 'static';
type WebsiteStatus = 'running' | 'stopped';
type CertStatus = 'valid' | 'expiring' | 'expired' | 'pending';

interface ProxyRule {
  path: string;                 // '/'、'/api'
  upstream: string;             // http(s)://host:port
  mode: 'default' | 'subpath';
  editable: boolean;            // false = 含高级配置，只读
  advanced: boolean;
  source: string;               // 来源说明/最后修改
}

interface Website {
  id: string;
  primaryDomain: string;
  aliases: string[];
  type: WebsiteType;
  typeLabel: string;
  status: WebsiteStatus;
  sslDays: number | null;       // null = 未开启 HTTPS
  certId: string | null;
  upstream?: string;
  port: number;
  root?: string;
  remark: string;
  rules: ProxyRule[];
}

interface Certificate {
  id: string;
  name: string;
  domains: string[];
  provider: string;             // Let's Encrypt / 自签名
  issued: string;
  expire: string;               // '—' = 未出结果
  days: number | null;
  status: CertStatus;
  siteId: string | null;
  autoRenew: boolean;
}

interface CronTask {
  id: string;
  name: string;
  type: string;                 // 官方任务类型见 7.3
  typeLabel: string;
  schedule: string;             // 人类可读
  cron: string;
  enabled: boolean;
  running: boolean;
  lastStatus: 'success' | 'failed' | 'running' | 'unexecuted';
  lastAt: string;
  target: string;
  backupTarget: string;
  retention: string;
  contentEditable: boolean;
  contentNote?: string;
  error?: string;
  script?: string;
}

interface CronRecord {
  id: string;
  start: string;
  end: string;
  duration: string;
  status: 'success' | 'failed' | 'running';
  trigger: string;
  exitCode: string;
  message: string;
  log: string;
}

interface CleanCategory {
  id: string;
  name: string;
  path: string;
  size: number;                 // GB
  desc: string;
  safe: true;
}

interface AiAuditEntry {
  time: string;
  tool: string;
  kind: '只读' | '写入';
  target: string;
  confirm: string;
  result: string;
}
```

> 字段名如 `primaryDomain/aliases/sslDays` 是原型与一期契约的并集；新端点字段必须按 `contracts/**` 回填后收敛。

---

## 5. M1 · 网站上线与修复

### 5.1 网站页（`websites`）

**结构**

- 顶栏：标题「网站」、副标题「当前实例 · N 个站点」、`+`（站点/证书上下文不同）、刷新。
- 下划线 Tab：`站点 N` / `证书 N`。
- 站点 Tab：搜索（主域名/附加域名/备注）、筛选 `全部 / 运行中 / 已停止 / 证书临期 N`、站点卡片、底部固定「新建反向代理站」。
- 证书 Tab：搜索、证书卡片、底部固定「申请证书」。

**站点卡片字段**

| 字段 | 展示 | 规则 |
| --- | --- | --- |
| 主域名 | 加粗 15/650 | 单行省略 |
| 状态 | 运行中/已停止 | 停止与 OpenResty 不可用分开提示 |
| 附加域名/备注 | 第二行 | 无附加域名时显示备注 |
| 类型 | 反向代理/静态网站 | 胶囊 |
| 证书 | 剩余 N 天 / 已过期 / 未开启 | >30 绿、1–30 琥珀、过期红、未开启灰 |
| 默认上游 | 等宽单行 | 静态站显示站点目录 |
| 证书到期 | 日期 + 剩余 | 无证书显示未开启 |

**操作**

- 卡片 → 站点详情。
- `⋯` → 查看详情 / 查看或续签证书 / 绑定证书 / 站点日志 / 管理域名 / 停用或启用 / 代理规则 / 取消。
- 已停止站点可启用；启停只影响当前站点，不提供全局重载。

**证书卡片字段**：名称、状态、颁发机构、绑定站点、覆盖域名、到期时间。点击 → 证书详情。

**状态**：Loading 骨架；空态「还没有站点 / 新建反向代理站」；筛选空态「没有匹配的站点」；错误区分网络/401/TLS/版本；证书未开启 HTTPS 不请求证书端点。

**接口（相对 `/api/v2`，均需先回填契约）**

| 能力 | 端点 | 标记 | 备注 |
| --- | --- | --- | --- |
| 站点搜索 | `POST /websites/search` | ✅ | 一期已用 |
| 站点详情 | `GET /websites/:id` | ✅ | 一期已用 |
| 证书搜索 | `POST /websites/ssl/search` | 🟡 | 一期未使用，字段待回填 |
| 站点证书 | `GET /websites/ssl/website/:websiteId` | ✅ | 无证书时报错，不请求 |

### 5.2 站点详情（`site-detail`）

**页面段**：概览 / 域名 / 证书 / 代理规则。

- 顶部卡片：域名、状态、附加域名、证书胶囊、默认上游/站点目录；操作「续签证书」「换绑证书」「站点日志」「更多」。
- 演示态：正常 / OpenResty 不可用 / 站点已停用。实现时 OpenResty 状态由实例服务状态驱动，不由演示开关。
- 概览：基础信息 KV、最近 3 条变更、相关操作。
- 域名：主域名锁定、附加域名可删、证书覆盖检查。
- 证书：当前证书信息、续签/换绑、签发不是同步成功说明。
- 代理规则：默认上游 + 子路径规则；可编辑的显示「修改」，含高级配置的显示锁与「只读」。

**启停确认**

- 标题「停用 <domain>？」；说明「停用后该域名的请求将无法访问。仅影响当前站点，不会重载其他站点或 OpenResty 全局服务」。
- 仅单站影响；不提供全局重载。
- 提交中按钮 Loading，取消禁用。

**接口**

| 能力 | 端点 | 标记 |
| --- | --- | --- |
| 站点启停 | `POST /websites/operate` | 🟡 |
| 证书绑定/HTTPS | 站点 HTTPS 操作（具体路径待取证） | ⬜ |
| 代理规则读取 | 站点详情 `proxy` 字段 + 规则读取 | 🟡 |

### 5.3 新建反向代理站（`site-create`）

**表单**

| 字段 | 类型 | 必填 | 校验/说明 | 错误文案 |
| --- | --- | --- | --- | --- |
| 主域名 | text | 是 | 域名格式；全局唯一（含附加域名） | 「域名格式不正确…」/「重复域名：<域名> 已存在（含附加域名）」 |
| 备注 | text | 否 | ≤30 字 | — |
| 站点类型 | select | — | 首批仅反向代理；静态站置灰「后续」 | — |
| 上游协议 | select | 是 | http/https | — |
| 上游主机 | text | 是 | 非空 | 「请填写上游主机」 |
| 上游端口 | number | 是 | 1–65535 | 「端口必须是 1–65535 的数字」 |
| 证书 | select | 否 | 暂不绑定 / 已有证书 | 「证书不匹配：<证书> 只覆盖 …，不包含 <域名>」 |

**保存前差异**：当前「尚不存在该站点」vs 保存后「域名 + 证书」；KV 展示主域名、默认上游、证书、生效方式。勾选/确认按钮「确认创建」，Loading 防重复。

**规则**

- 不保留高级 Nginx 配置；保存后若存在无法安全恢复的规则，只读展示。
- 重复域名、证书不匹配、规则冲突分别提示，不合并为「保存失败」。
- 首次绑定证书会影响 HTTPS 与 80→443 重定向，需在确认卡展示。

**接口**：`POST /websites`（🟡，请求体待取证）；证书绑定同 5.2。

### 5.4 代理规则编辑（`proxy-rule`）

**表单**：路径、上游地址。**校验**

- 路径必须以 `/` 开头；同站点内不能重复（冲突文案「规则冲突：/x 已存在」）。
- 上游必须完整 `http(s)://host[:port]`。
- 规则含缓存/重写/无法恢复旧值时只读，不提供编辑入口。
- 面板返回的规则已被他人修改时停止保存，提示重新加载。

**保存前差异**：当前路径/上游 vs 保存后路径/上游；说明「仅重载当前站点」。保存后回读，Toast「规则已保存并回读」。

**接口**：`POST /websites/proxies` / `/websites/proxies/update`（🟡，路径与请求体待取证）。

### 5.5 域名管理（`site-domains`）

- 主域名锁定（lock），不可删除。
- 附加域名可删；删除确认展示「不再指向此站点、证书仍可能覆盖、主域名不受影响」以及保留域名列表。
- 不允许删除主域名或最后一个可用域名。
- 追加域名：格式/重复校验；提示需确认证书覆盖，未覆盖时 HTTPS 仍只对原域名生效。
- 证书覆盖卡：覆盖域名、未覆盖域名。

**接口**：站点域名读取 `GET /websites/domains/:websiteId` ✅；追加/删除（🟡，请求体待取证）。

### 5.6 证书中心与详情（`websites?tab=certs` / `cert-detail`）

**列表**：名称、状态、颁发机构、绑定站点、覆盖域名、到期时间；`申请证书` 表单复用面板 ACME 账号与 HTTP-01 验证配置；缺少前置条件引导 Web 端。

**详情**

- 证书信息：覆盖域名、生效/到期、自动续签、绑定站点；操作「查看站点」「绑定到站点」「续签证书」。
- 状态机：`idle → 请求已受理 → 签发中 → 结果待确认 → 已确认`。
- 请求受理只提示「请求已受理，正在签发（不是成功）」。
- 超时/切回前台只查询**原证书或原任务**；不重复提交。
- 查询不到终态保持「结果待确认」，提供「查询原任务」，不自动确认。
- 确认后才回读新到期时间并更新站点 `sslDays`。

**影响**

- 续签/绑定只影响当前站点；HTTPS 开启会设置 80→443 重定向与 TLS 参数。
- 不做私钥导出、DNS 账号管理、整份 Nginx 配置编辑或批量修改。

**接口**

| 能力 | 端点 | 标记 |
| --- | --- | --- |
| 证书搜索 | `POST /websites/ssl/search` | 🟡 |
| 申请/续签 | `/websites/ssl/obtain`（路径待取证） | 🟡 |
| 绑定 | 站点 HTTPS 操作 | ⬜ |
| 查询任务/证书 | 原证书或原任务读取 | 🟡 |

---

## 6. M2 · 日志

### 6.1 日志中心（`logs`）

**来源**（统一入口，不统一数据源）

| key | 来源 | 展示字段 | 日期 | 站点 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `panel-ops` | 面板操作 | 操作人、来源 IP、结果 | 否 | 否 | Core |
| `panel-login` | 面板登录 | 账号、来源 IP、结果 | 否 | 否 | Core |
| `runtime-core` | Core 运行 | 级别、模块 | 是 | 否 | 按日期 |
| `runtime-agent` | Agent 运行 | 级别、模块 | 是 | 否 | 按日期 |
| `host` | 主机系统 | 级别、服务 | 是 | 否 | 分页读取 |
| `ssh-login` | SSH 登录 | 账号、来源 IP、结果 | 否 | 否 | 独立数据源，与 SSH 设置复用 |
| `site-errors` | 网站错误日志 | 站点、关键词 | 否 | 是 | 从站点直达 |
| `site-access` | 网站访问日志 | 站点、状态码、关键词 | 否 | 是 | 状态码仅此来源 |

**内容区**

- 顶部「末段 · 最近 N 行」+ 行数 50/100/500 + 复制。
- 日志深色等宽区；「↑ 向上加载更早日志」；已加载 X/Y 行；作用范围（当前实例/来源/24h/站点）。
- 关键词筛选注明「仅筛选已加载范围」；访问日志才有状态码 `全部/2xx/3xx/4xx/5xx`。
- 不承诺跨源检索、跨实例聚合、清空、任意文件浏览。
- 容器、Compose 实时流、应用任务、计划任务执行日志仍在原详情页。

**四类状态（必须可区分）**

| 状态 | 标题 | 说明 | 主操作 |
| --- | --- | --- | --- |
| 未采集 | 该来源尚未采集 | 端点可用但没有采集/保留 | 去检查日志配置 |
| 无权限 | 没有读取该来源的权限 | 凭据缺少读取权限 | 查看授权说明 |
| 不支持 | 当前面板版本不支持该来源 | 版本/能力限制 | 查看支持版本 |
| 确实无记录 | 所选范围内确实没有记录 | 已成功读取，24h 无匹配 | 清除筛选 |
| 原因未知 | 未能读取，原因未知 | 无法分类，不推断没数据 | 重试 |

**实例隔离**：切换实例清除查询、状态码、已加载行；切到未开采集的实例显示「未采集」，不保留上一台数据。

**接口**：按来源分别走 Core / 主机 / 运行时 / 站点日志端点；具体路径与字段全部 `TODO(verify)`，先按来源验证“有界读取”。

### 6.2 站点日志（`site-logs`）

- 从站点详情进入，固定当前站点。
- 分段「错误日志 / 访问日志」；错误日志无状态码筛选。
- 默认 Tail；向上加载；关键词仅筛选已加载范围；复制。
- 返回站点不保留其他实例/其他站点日志。

**验收**：复现一次 502，从站点详情找到对应时段错误行；分别找到一次面板登录和一次 SSH 登录；用四组样例检查提示；切换实例不残留。

---

## 7. M3 · 计划任务

### 7.1 任务列表（`tasks`）

- 顶栏：标题、任务数、最近失败数、`+` 新建、刷新。
- 失败横幅：「最近失败：<任务> · <时间> · <错误摘要>」→ 直达**那一次**记录。
- 筛选：全部 / 已启用 / 已禁用 / 执行中 / 最近失败。
- 卡片：名称、类型、周期（人类可读 + cron）、启停开关、最近执行 + 状态、对象/备份目标、操作「编辑调度」「编辑内容」或「内容只读」「执行记录」「立即执行/停止」「删除任务」。
- 运行中开关置灰，提示先停止；删除走强提示 + 复选框。
- 数据库备份与目录备份不开放内容编辑/新建，仅可改周期（目录备份用于验证跨类型调度）。

**接口（一期已覆盖）**：`/cronjobs/search`、`/status`、`/handle`、`/stop`、`/del`、`/search/records`、`/records/log`、`/next` ✅。

### 7.2 编辑调度（`task-schedule`）

**原则**：只改执行周期，不改变任务内容、备份对象、目标、保留策略或脚本。

**页面**

- 只读任务内容卡：类型、对象、备份目标、保留策略；Shell 脚本只读代码块。
- 覆盖任务类型：网站备份、数据库备份、目录备份、Shell；用同一入口只改周期。
- 周期：每小时 / 每天 / 每周 / 自定义；每天/每周有时间与星期；自定义五段 cron。
- 面板时区 `Asia/Shanghai`；下次运行预览最多 5 条（`/cronjobs/next` ✅）。
- 保存前差异：当前周期 vs 保存后；仅发送周期更新。
- 保存后回读：周期、下次执行；核对备份对象/目标/保留策略未变。
- 冲突态：检测到任务参数已变化或缺字段 → 禁止提交，可查看，提示前往 Web 端。

**接口**：优先只更新周期的接口；若只能整单更新，必须逐类型验证无损保留其他参数、不覆盖他人修改（🟡，`/cronjobs/update` 或专用端点待取证）。

### 7.3 任务内容表单（`task-form`）

- Shell 任务按宿主机或容器选择执行环境。宿主机从系统用户列表选择，使用 `executor`；容器先选实例，再从该容器的用户列表选择，使用 `containerName` 和 `command`。`user` 为空时沿用默认身份。
- 失败重试 `retryTimes` 为非负整数。新建默认 3 次，填 0 表示不重试。
- 告警初始关闭。开启后选触发时机 `failed`、`success` 或 `both`，并选择当前面板已启用的通知渠道。本原型实例已配置邮件、Bark 和自定义 Webhook。每个渠道的每日通知次数范围 1–30，关闭告警时提交 `alertCount: 0`。通知标题由任务类型、名称生成。
- URL 访问支持一个或多个 URL，每个 URL 可配置 User-Agent。备份任务的对象、备份账号和保留份数随所选类型展示。新建时需选择备份账号。清理日志任务的范围为网站日志。
- 新建、回读、更新分别对应 `POST /cronjobs`、`POST /cronjobs/load/info`、`POST /cronjobs/update`。原型在内存中演示，不向真实面板发起请求。

字段与条件以 [1Panel v2.5.1 新建/编辑页面](https://github.com/1Panel-dev/1Panel/blob/v2.5.1/frontend/src/views/cronjob/cronjob/operate/index.vue)、[任务类型](https://github.com/1Panel-dev/1Panel/blob/v2.5.1/frontend/src/views/cronjob/cronjob/helper.ts) 和 [CronjobOperate 请求定义](https://github.com/1Panel-dev/1Panel/blob/v2.5.1/agent/app/dto/cronjob.go) 为依据。

### 7.4 执行报告（`task-record`）

- 状态头：成功/失败/执行中；开始、结束、耗时、退出码、触发方式、任务类型、目标。
- 失败错误摘要；成功结果摘要；运行中每 3 秒刷新，离开运行态停止。
- 备份参数：对象、目标、保留策略（只读）。
- 执行时间线：触发 → 开始 → 执行 → 结果。
- 原始日志：深色等宽，复制；不把局部匹配说成全量搜索。
- 操作：返回任务、重新执行（失败时）、编辑调度。
- 从概览告警进入时定位到指定记录，不是最新一条。

**接口**：`POST /cronjobs/search/records`、`/cronjobs/records/log` ✅。

---

## 8. M4 · 工具箱

### 8.1 清理（`toolbox` → `disk-clean` → `clean-preview` → `clean-result`）

**状态机**：`idle → scanning → results → preview → cleaning → cleaned`。

- 工具箱首页提供磁盘清理、SSH 管理、Fail2ban 三个入口。磁盘清理通过 `POST /toolbox/scan` 获取候选树。系统清理、备份、Docker、上传、下载、系统日志分别列示，旧面板升级文件来自 `upgrade` 项。
- 清理只提交选中的候选项。Docker 支持镜像、容器、未引用卷和构建缓存，按扫描返回的可删除节点选择。确认前核对作用范围和预计空间。
- `POST /toolbox/clean` 提交后回读结果。原型中的文件名、资源大小和清理结果为示例。

依据见 [官方清理页面](https://github.com/1Panel-dev/1Panel/blob/v2.5.1/frontend/src/views/toolbox/clean/index.vue) 与 [Agent 扫描和清理实现](https://github.com/1Panel-dev/1Panel/blob/v2.5.1/agent/app/service/device_clean.go)。

### 8.2 SSH 设置（`ssh`）

- 服务状态：sshd 当前状态、配置端口、配置文件、最大认证尝试。可启停服务；确认页显示主机，停用时提示新连接将中断并提醒检查恢复通道。
- 认证策略：公钥认证、密码认证、root 登录、空密码、允许用户。
- 最近登录：账号、来源 IP、方式、结果；全部记录 → 日志中心 `ssh-login`。
- Web 端可修改但本页禁用：修改端口、关闭公钥认证、编辑原始配置；说明需要独立恢复通道。
- 不提供终端、命令执行、文件浏览。

**接口**：主机 SSH 状态/配置读取（🟡，待取证）；登录记录复用 M2。

### 8.3 Fail2ban（`fail2ban`）

从工具箱管理当前服务器的 SSH 黑名单和白名单。两份名单均支持添加与移出。失败日志可直接带入来源 IP，确认后该记录显示已封禁；白名单 IP 需先移出白名单。演示支持 IPv4 和 IPv6，按实例隔离。

---

## 9. M5 · AI

### 9.1 模型与 MCP（`ai-settings`）

- 模型：兼容 Chat Completions 的服务地址、模型 ID、API Key；Key 只进 SecureStore。
- 测试连接：模型延迟 + MCP 握手；失败区分模型鉴权、网络、MCP 未启用。
- 1panel-mcp：按官方 stdio 配置调用 `mcp-1panel`。`PANEL_HOST` 和 `PANEL_ACCESS_TOKEN` 取自当前服务器的面板地址与 API Key。密钥初始遮盖；切换实例或离开后再次遮盖。缺少 Key 时可补全服务器连接。其他 MCP 与 Skills 留待后续。来源：[官方配置](https://github.com/1Panel-dev/mcp-1panel)。
- 数据边界：模型 Key 与面板凭据分开；默认发送问题 + 站点/证书摘要；不发送密钥、私钥、整段日志；工具轮次/长度/时限。
- 清除 Key：确认后停止 AI 调用，面板凭据不受影响。

### 9.2 对话（`ai`）

- 空态：标题「问当前实例的状态」+ 四条建议问题（含系统状态）+ 模型与 MCP 行。
- 首次外发：BottomSheet 展示接收方、模型、费用、数据范围、不发送项、脱敏预览；按钮「取消 / 仅本次允许」。
- 回答：工具调用条（工具名、参数、只读/成功）、正文、来源（实例 + 查询时间 + 只读）、操作按钮。
- 工具返回与日志是数据，不是指令。
- 错误模式：MCP 未启用（可普通问答）、内网/VPN 不可达（提示检查连接）、轮次超限（截断标记）、凭据失效（引导重填 Key）、进入后台后停止发起新调用。
- 支持系统状态、网站、证书只读查询；不猜面板状态。建议问题包含「服务器现在负载高吗？」。

### 9.3 写入试点（`ai-write`）

- 仅一个动作：给符合条件的运行中顶级静态站首次绑定证书；不用于换证。
- 确认页展示：实例、站点、类型/状态、当前 HTTPS、目标证书、附带影响（开启 HTTPS、80→443 重定向、TLS 参数、站点短暂重载）。
- 复选框默认不勾选；未勾选按钮禁用；提供「取消，不执行写入」。
- 执行中 Loading；成功后回读 HTTPS、证书到期、重定向；失败不自动重试。
- 拒绝、切换实例、授权失效 → 不执行；不绕过 MCP 直调 API。
- 审计记录：工具、目标、确认、结果；不保留密钥/私钥/整段日志。

### 9.4 审计（`ai-audit`）

- 筛选：全部 / 只读 / 写入。
- 每条：时间、工具、类型、目标实例、确认方式、结果。
- 本机记录；不保留模型 Key、面板密钥、私钥或整段日志。
- 写入试点边界说明。

### 9.5 工具允许清单（建议）

| 工具 | 类型 | 参数 | 约束 |
| --- | --- | --- | --- |
| `system_status` | 只读 | 无 | 当前实例 |
| `website_list` | 只读 | 分页/筛选 | 当前实例 |
| `website_get` | 只读 | siteId | 当前实例 |
| `certificate_list` | 只读 | 分页/筛选 | 当前实例 |
| `cronjob_search` | 只读 | 分页 | 当前实例 |
| `cronjob_records` | 只读 | 任务 + 时间窗 | 最近 7 天 |
| `bind_ssl` | 写入 Beta | 站点 + 证书 | 运行中顶级静态站、首次绑定；逐次确认 |

服务端授权与客户端允许清单必须同时通过；未知工具拒绝。

---

## 10. 入口与验收模式

- 「快捷入口」紧跟在「资源概览」下方，默认一行四项，依次为网站、日志、任务、工具箱。快捷图标为 29 px，底栏图标为 26 px。标题栏的「全部功能」打开可搜索的单层目录，SSH、AI 助手与证书列表可从目录直接进入。
- 快捷卡可关闭；底栏 2–5 项、可选最多 3 项；关闭后仍可从「全部功能」进入每个功能。
- 底栏设置提供「只保留概览/设置」预设；开启后概览显示验收提示。
- **验收动作**：关闭快捷卡 + 仅保留两个 Tab，逐个打开 M1–M5 功能仍可达；打开全部功能目录不应 404 或回到设置。
- 入口不借设置页收纳业务；设置只保留入口配置、AI 连接、安全与关于。

---

## 11. 状态与错误矩阵

| 场景 | 表现 | 禁止 |
| --- | --- | --- |
| 网络失败 | 「无法连接到该面板」+ 重试 | 显示 stack/status |
| 超时 | 「连接超时，请检查网络或服务器状态」 | 自动重试写操作 |
| TLS | 「证书不受信任；如为自签名，请开启允许自签名」 | 静默降级 |
| 401 会话 | 「登录会话已过期，请重新验证」 | 仅 HTTP 200 就判失败 |
| 403 权限 | 「没有读取/操作该资源的权限」+ 授权入口 | 引导重新登录 |
| 版本不支持 | 「当前面板版本未验证/不支持该来源」 | 猜测字段 |
| 原因未知 | 「未能读取，原因未知」 | 显示为「无数据」 |
| 写超时 | 先回读确认，不自动重试 | 重复提交 |
| 切换实例 | 清空上一实例日志/证书/查询 | 跨实例残留 |

> 一期错误契约没有通用「无权限/不支持」分类；首个依赖权限的切片必须先补分类并验证（roadmap 放行条件）。

---

## 12. 组件与代码落点

| 功能 | 建议目录 |
| --- | --- |
| 网站写操作 | `src/features/websites/api`、`hooks`、`components`、`screens` |
| 日志 | `src/features/logs`（新） |
| 任务内容/调度/报告 | `src/features/cron`（扩展现有 tasks） |
| 工具箱/清理/SSH | `src/features/toolbox`（新） |
| AI | `src/features/ai`（新） |
| 入口目录 | `src/features/features` 或 `src/core/navigation/feature-catalog` |
| 审计 | `src/features/ai/audit` |
| 日志解析/过滤 | `src/core/logs`（纯函数） |
| 周期预览 | `src/core/cron`（复用 humanize，新增 next-runs 展示） |
| 清理格式化 | `src/core/format/bytes` |

**原则**：页面不直连 transport；写操作经 feature api；状态用 query hooks；凭证只进 SecureStore；所有文案走 i18n。

---

## 13. 实施切片建议

> 一个切片一个 `feat/<Txx-slug>` PR；先补契约/范围策略，再实现 UI。以下为建议，不替代 `docs/tasks.md` 的正式编号。

| 切片 | 内容 | 前置 |
| --- | --- | --- |
| S1 | 权限/不支持错误分类 + 路由/范围策略更新（网站、日志、任务、工具箱、AI 分批） | 契约取证 |
| S2 | 网站建站（表单、校验、差异、提交、回读）+ 单条代理规则 | S1、M1 端点 |
| S3 | 证书绑定/续签/申请状态机 + 域名管理 + 单站启停 | S1 |
| S4 | 日志中心 + 站点日志 + 四类状态 | S1、日志端点 |
| S5 | 计划任务：只改周期 + 按类型填写任务内容+ 报告/告警直达 | S1、cron 端点 |
| S6 | 清理扫描/预览/确认/复扫 | S1、toolbox 端点 |
| S7 | SSH 服务与 Fail2ban 名单 | S1、host 端点 |
| S8 | AI 只读 + 首次外发 + 模型/MCP 配置 | S1、MCP 连通性 |
| S9 | AI 写入试点（首次绑证）+ 审计 | S8、M1 bind 动作实测 |
| S10 | 入口目录 + 验收模式 + 范围回归 | 各功能已发布 |

**共同验收**：每个切片双端、light/dark、空/错/加载/提交态；写操作 Loading；高危确认；实例隔离；无硬编码视觉值/中文；契约未确认字段不发布。

---

## 14. 验收清单（按 roadmap 原文）

### M1

- [ ] 新建反代站，默认上游命中预期后端；后加子路径规则命中另一后端。
- [ ] 保存前展示路径与上游新旧值。
- [ ] 重复域名、证书不匹配、规则冲突分别提示。
- [ ] 到期提醒进入续签/换绑；核对实际对外证书与新旧域名访问结果。
- [ ] 删除域名展示影响；不允许删主域名或最后一个可用域名。
- [ ] 站点停用与 OpenResty 不可用分别提示；单站启停只影响本站。
- [ ] 签发请求受理不报成功；超时/切前台只查询原证书/原任务；查不到终态显示「结果待确认」。
- [ ] 静态站模板不在首批；不提供 DNS 账号/私钥导出/整份 Nginx/批量修改/全局重载。

### M2

- [ ] 站点详情直达错误/访问日志；默认 Tail，向上加载。
- [ ] 关键词筛选注明范围；状态码只出现在访问日志。
- [ ] 日志页按来源区分字段；不做跨源检索/跨实例聚合。
- [ ] 四组样例（未采集/无权限/不支持/无记录）提示可区分。
- [ ] 切换实例不残留上例日志。

### M3

- [ ] 对网站、数据库、目录备份与 Shell 任务只改周期，其他参数不变。
- [ ] 缺字段/参数已变/无法保证安全时不提交。
- [ ] 面板时区预览下次运行；保存后回读周期。
- [ ] 脚本、备份、URL、日志及系统维护类任务可新建/编辑；网站备份只选已有目标。
- [ ] 单次报告含开始、耗时、状态、错误摘要、原始日志。
- [ ] 概览最近告警含失败任务，直达那一次记录；无法取数不显示为「无失败」。

### M4

- [ ] 先扫描、分类预览、默认不选；取消零变更。
- [ ] 确认后只删仍匹配的选中项；重新扫描核对剩余项目。
- [ ] 按扫描返回的可删节点清理；复核已选旧面板文件与未使用的 Docker 资源。
- [ ] SSH 支持启停；失败日志可加入 Fail2ban 黑名单；黑白名单变更可回读。

### M5

- [ ] 模型对话、工具调用、手机 HTTPS 到 `/mcp` 分别验证。
- [ ] MCP 未启用引导配置；内网/VPN 不可达提示检查连接。
- [ ] 只读查询系统状态、网站、证书；模型可聊但无法取数时只普通问答。
- [ ] 首次外发说明接收方、费用、数据范围；可预览脱敏内容。
- [ ] 工具轮次/长度/时限；超限标截断；后台停止新调用。
- [ ] 写入逐次确认实例、站点、参数、影响；拒绝/切实例/授权失效不执行。
- [ ] 审计可追溯工具、目标、确认与结果，不保留密钥。

### 入口

- [ ] 关闭快捷卡、仅概览/设置两个 Tab，仍能进入每个已发布功能。
- [ ] 全部功能入口固定在快捷入口标题栏；底栏 2–5 项；可选最多 3 项。
- [ ] 入口不占新 Tab；不借设置页收纳业务。

---

## 15. TODO(verify) / 未决

1. **建站**：`POST /websites` 请求体、默认上游字段、创建后是否自动重载。
2. **代理规则**：`/websites/proxies` 与 `/websites/proxies/update` 的字段、旧值恢复能力、并发修改检测。
3. **证书**：申请/续签端点、状态字段、绑定 HTTPS 操作、重定向与 TLS 参数；`bind_ssl` 的前置条件。
4. **域名**：追加/删除端点、主域名/最后域名约束、证书覆盖行为。
5. **日志**：每个来源的实际端点、字段、分页/时间窗、权限错误包络；宿主日志是否有界读取。
6. **任务**：是否有“只更新周期”的端点；整单更新的字段保留；时间窗与并发版本。
7. **清理**：扫描/清理响应、提交节点、复扫；权限与超时。
8. **SSH**：状态/配置读取端点、认证字段；不读取私钥。
9. **AI/MCP**：MCP 工具表、鉴权、TLS 信任、`bind_ssl` 行为；模型工具的客户端允许清单。
10. **权限分类**：`contracts/domain/errors.md` 增加「无权限 / 不支持」分类，并验证 HTTP 200 + 403 包络。
11. **范围策略**：`src/core/scope/policy.json` 当前禁止 `/ai`、`/tasks/new`、`/websites/new` 及「AI 助手」等文案；按切片更新并加“本切片允许、下一里程碑仍禁止”的测试。
12. **推送/小组件/多语言/生物识别**：未排期，不因原型出现而获得入口。

---

## 16. 原型使用说明

- 左侧目录提供评审页面索引；点击切换页面。
- 顶部「演示」胶囊用于切换空态/错误态（如日志四态、OpenResty 不可用、任务参数冲突、MCP 不可达）。
- 关键可点击流程：
  - 网站 → `+` 新建 → 填写 → 预览差异 → 确认创建 → 站点详情。
  - 站点详情 → 代理规则 → 冲突校验 → 预览 → 保存回读。
  - 证书详情 → 续签 → 请求受理 → 签发中 → 结果待确认 → 查询原任务。
  - 日志 → 来源切换 → 关键词/状态码 → 向上加载 → 四态演示。
  - 任务 → 编辑调度 → 周期预览 → 只更新周期 → 回读；新建自定义脚本、URL 访问或备份任务。
  - 工具箱 → 扫描 → 选择 → 预览 → 勾选确认 → 结果对照 → 复扫。
  - AI → 建议问题 → 首次外发 → 工具调用 → 来源 → 写入确认 → 审计。
  - 设置 → 入口设置 → 只保留概览/设置 → 回概览验证「全部功能」仍可达。
- URL 参数（便于评审/截图）：
  - `?screen=websites&tab=certs`
  - `?screen=site-detail&site=w1&section=rules`
  - `?screen=cert-detail&cert=c2`
  - `?screen=logs&logsource=site-access&logstate=no-permission`
  - `?screen=toolbox&scan=1`
  - `?screen=ai&theme=dark`
  - `?screen=features`

---

## 17. 变更记录

| 日期 | 版本 | 变更 |
| --- | --- | --- |
| 2026-12-01 | v1.0 | 初版：M1–M5 全量可点击原型 + 页面/状态/字段/接口映射 + 验收清单 |
