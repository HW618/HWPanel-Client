# 契约 · 日志

服务：Core `/api/v2/core/logs/**`、系统 `/api/v2/logs/**`、SSH `/api/v2/hosts/ssh/log`、
网站 `/api/v2/websites/log/search`。

## 变更

- 2026-12-01 / R4 / 初版：在 v2.5.1 真实面板取证，补全四类日志来源与有界读取
- 2026-12-07 / R7 / SSH 登录日志补 `dateIso`（面板原始 `date`，ISO），供批量封禁按时间段筛选；
  同日实测 `POST /hosts/ssh/log` 在 `pageSize=500` 时正常返回

## 1. 端点

| 标记 | 方法 | 路径 | 用途 | 分页 |
|---|---|---|---|---|
| ✅ | POST | `/core/logs/operation` | 面板操作日志 | page/pageSize，最新在前 |
| ✅ | POST | `/core/logs/login` | 面板登录日志 | page/pageSize，最新在前 |
| ✅ | POST | `/hosts/ssh/log` | SSH 登录日志 | page/pageSize，最新在前 |
| ✅ | GET | `/logs/system/status` | 系统日志来源能力 | — |
| ✅ | GET | `/logs/system/files` | journalctl 模式下的日期列表 | — |
| ✅ | GET | `/logs/system/services` | 可筛选的服务名 | — |
| ✅ | POST | `/logs/system/read` | 主机 / Core / Agent 日志 | cursor，最新在前，≤500 行 |
| ✅ | POST | `/websites/log/search` | 网站错误 / 访问日志 | page/pageSize，**从文件头开始** |

**不调用**：`/core/logs/clean`、`/hosts/ssh/log/clean`、`/hosts/ssh/log/export`、
`/websites/log/operate`（开关/删除/清空）。R4 只读。

## 2. 请求体

```ts
// 面板操作
{ page: number; pageSize: number }
// 面板登录
{ page: number; pageSize: number }
// SSH 登录；status 只传面板枚举
{ page: number; pageSize: number; Status: 'All' | 'Success' | 'Failed' }
// 系统日志
{ pageSize: 1..500; cursor?: string; service?: string }
// 网站日志
{ id: number; logType: 'access.log' | 'error.log'; page: number; pageSize: number }
```

## 3. 客户端类型

```ts
export type LogSourceId =
  | 'panel-ops' | 'panel-login' | 'runtime-core' | 'runtime-agent'
  | 'host' | 'ssh-login' | 'site-errors' | 'site-access';

export interface PanelOperationLog {
  id: number; source: string; user: string; ip: string;
  path: string; method: string; status: string;
  detail: string;          // detailZH || detailEN
  createdAt: string;
}

export interface PanelLoginLog {
  id: number; user: string; ip: string; agent: string;
  status: string; createdAt: string;
}

export interface SshLoginLog {
  id: string; user: string; address: string; area: string;
  authMode: string; port: string; status: string;
  date: string;     // dateStr，用于展示
  dateIso: string;  // 面板原始 date（ISO），用于时间段筛选；缺失时为空
}

export interface SystemLogItem {
  time: string; priority: string; service: string; message: string;
}

export interface SystemLogPage {
  source: string; items: SystemLogItem[];
  hasMore: boolean; nextCursor: string;
}

export interface SiteLogPage {
  enable: boolean; end: boolean; content: string; path: string;
}
```

解析层白名单：上游多出的字段（`raw`、`apiKeyID`、`apiKeyName`、`userAgent`、`latency`、
`message` 等）一律丢弃；`message` 仅在失败时作为 `PanelError` 文案来源，不进入列表。

## 4. 分页语义

- **面板 / SSH 日志**：数据库分页，page 1 最新；向上加载 = `page + 1`。
- **系统日志**：游标分页；首次不带 `cursor`，向上加载把 `nextCursor` 原样带回；
  `hasMore:false` 即最早一行。`pageSize` 上限 500。
- **网站日志**：`page` 从文件头开始正序读取，`end:true` 表示到达末尾。
  客户端不把 page 1 当 Tail；先定位末尾页（指数探测 + 二分，最多 24 次请求），
  再从末尾页向前加载。超过探测上限时显示「只显示已读取范围」，不冒充完整 Tail。

## 5. 四类受限状态

| 状态 | 判定 | UI 文案 |
|---|---|---|
| 未采集 | 网站日志 `enable:false`；系统日志 `status.source` 为空或 `message` 非空 | 该来源尚未采集 |
| 无权限 | `PanelError.kind === 'permission'` | 没有读取该来源的权限 |
| 不支持 | `PanelError.kind === 'unsupported'` | 当前面板版本不支持该来源 |
| 确实无记录 | 读取成功且 `total === 0` / `items.length === 0` | 所选范围内确实没有记录 |
| 原因未知 | 其他错误（网络、5xx、解析失败） | 未能读取，原因未知 |

「无权限 / 不支持 / 原因未知」可以重试；「未采集」引导去 1Panel Web 端检查日志配置；
「确实无记录」提供清除筛选，不显示为错误。

## 6. 规则

1. 关键词、状态码筛选**只作用于已加载范围**，UI 必须注明。
2. 状态码筛选只出现在网站访问日志；错误日志与其他来源不显示状态码筛选。
3. 换实例（`serverId` 变化）清空已加载行、页码、游标、筛选与状态码选择。
4. 不做跨来源检索、跨实例聚合、清空日志、任意文件浏览。
5. 复制只复制当前已加载（或筛选后）的行，不承诺完整日志。
