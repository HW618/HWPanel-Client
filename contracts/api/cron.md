# 契约 · 计划任务

服务：`/api/v2/cronjobs`（`agent/router/ro_cronjob.go`）

## 变更

- 2026-11-27 / T11 / 初版，端点已核实，响应字段待回填
- 2026-11-30 / T11 / 实机与上游源码回填：列表/启停/执行/停止/删除/记录请求体，
  记录状态与「运行中」判定，`/records/log` 返回纯文本
- 2026-12-01 / R5 / 实机取证：无专用周期端点，`/cronjobs/update` 为整单更新；
  Shell/网站/目录/数据库逐类型验证只改 `spec` 其余字段不变；URL 与网站备份创建/内容更新；
  记录字段 `records`/`targetPath`/`file` 与时间窗强制；备份目标只读列表
- 2026-12-02 / R5 / 补充 Shell 与日志清理创建/内容编辑；宿主用户、容器与容器用户
  只读列表端点实机验证；容器 Shell 以 `containerName` + `command` + `user` 执行
- 2026-12-03 / R5 / URL 访问支持多条 `urlItems` 与逐条 `header`（User-Agent）；
  顶层 `url` 为面板逗号拼接值
- 2026-12-07 / R9 / 放开任务告警：按 `dto.CronjobOperate` 增加
  `alertTriggerMode` / `alertMethod` / `alertTitle` / `alertCount`，渠道来自
  `/alert/config/info`；新建默认类型改为 Shell

## 1. 端点

| 标记 | 方法 | 路径 | 用途 |
|---|---|---|---|
| ✅ | POST | `/cronjobs/search` | 任务列表 |
| ✅ | GET | `/cronjobs/capabilities` | 面板能力（**客户端一期不调用**） |
| ✅ | POST | `/cronjobs/load/info` | 任务详情 |
| ✅ | POST | `/cronjobs/status` | 启用 / 禁用 |
| ✅ | POST | `/cronjobs/handle` | 立即执行 |
| ✅ | POST | `/cronjobs/stop` | 停止运行中的任务 |
| ✅ | POST | `/cronjobs/del` | 删除 |
| ✅ | POST | `/cronjobs/search/records` | 执行历史（需时间窗） |
| ✅ | POST | `/cronjobs/records/log` | 单次执行日志 |
| ✅ | POST | `/cronjobs/next` | 下次执行时间 |
| ✅ | POST | `/cronjobs` | 创建 URL 访问 / 网站备份 / Shell / 日志清理任务（R5） |
| ✅ | POST | `/cronjobs/update` | **整单**更新（R5 只改周期/内容） |
| ✅ | POST | `/backups/search` | 已存在的备份目标（R5 表单只读） |
| ✅ | GET | `/toolbox/device/users` | 宿主机执行用户列表（R5 Shell） |
| ✅ | POST | `/containers/list` | 容器列表（R5 Shell，含已停止容器） |
| ✅ | POST | `/containers/users` | 单个容器内的用户列表（R5 Shell；停止容器返回 `null`） |
| ✅ | POST | `/alert/config/info` | **告警渠道**（R9；只取 `id/type/title/status`，丢弃 `config`） |

未列入的（导入导出、分组、清理记录）**一期禁止调用**。没有「只改周期」的端点；
`/cronjobs/update` 必须原样回传 `load/info` 的完整对象。

## 2. 客户端类型

```ts
export type CronRunStatus = 'success' | 'failed' | 'running' | 'unexecuted' | 'never';

export interface CronTask {
  id: number; name: string;
  type: string;               // shell / website / database / directory / curl …
  spec: string;               // 原样展示；可能以 && 连接多段
  status: string;             // Enable | Disable | Pending
  enabled: boolean;           // status === 'Enable'
  running: boolean;           // lastRecordStatus ∈ {Waiting, Running}
  lastRecordStatus: string;
  lastRecordTime: string;     // 面板无记录时为 '-', 客户端归一为 ''
}

export interface CronRecord {
  id: number; taskId: string;
  startTime: string; status: string;   // Waiting | Success | Failed | Unexecuted
  message: string;            // 失败摘要 / 结果摘要，可能为空
  intervalMs: number;         // 面板 interval（毫秒）
  result: string;             // 面板 records，可能为空
  targetPath: string;         // 备份产物路径，可能为空
}

/** load/info 的完整任务对象；raw 必须原样回传。 */
export interface CronTaskDetail {
  id: number; name: string; type: string; spec: string;
  website: string; dbType: string; dbName: string; sourceDir: string;
  url: string; urlItems: { url: string; header: string }[]; script: string;
  scriptMode: string; executor: string; command: string;
  containerName: string; user: string; scopes: string[];
  downloadAccountID: number; sourceAccountIDs: string; retainCopies: number;
  timeout: number; retryTimes: number;
  alertCount: number; alertTitle: string; alertMethod: string;
  alertTriggerMode: 'failed' | 'success' | 'both';
  raw: Record<string, unknown>;  // 含客户端不认识字段，整单更新时不得丢弃
}

/** POST /alert/config/info 的一项；config 可能含凭据，客户端不保留。 */
export interface CronAlertChannel {
  id: number; type: string; title: string; status: 'Enable' | 'Disable';
}
```

### 请求体（实测）

- `POST /cronjobs/search`：`{page:1,pageSize:100,info,groupIDs:[],orderBy:'createdAt',order:'descending'}`
- `POST /cronjobs/status`：`{id, status:'Enable'|'Disable'}`
- `POST /cronjobs/handle`：`{id}`
- `POST /cronjobs/stop`：`{id: recordId}`（**记录 ID**，不是任务 ID）
- `POST /cronjobs/del`：`{ids:[id], cleanData:false, cleanRemoteData:false}`
- `POST /cronjobs/search/records`：`{page:1,pageSize:50,cronjobID,startTime,endTime,status:''}`，
  时间窗必填（客户端取最近 7 天，ISO 字符串）
- `POST /cronjobs/records/log`：`{id: recordId}` → **纯文本字符串**（整份日志，非增量）
- `POST /cronjobs/next`：`{spec}` → `string[]`（最多 5 个时间）
- `POST /cronjobs/load/info`：`{id}` → 完整 `dto.CronjobOperate`
- `POST /cronjobs/update`：`load/info` 的完整对象（`name`/`spec`/`type` 必填，`timeout` ≥ 1）
- `POST /cronjobs`：完整对象；URL 访问需 `url` + `urlItems`，`urlItems` 可多项、
  每项 `{url, header}`，顶层 `url` 为各项 URL 的逗号拼接；网站备份需
  `website` + `downloadAccountID` + `sourceAccountIDs`（字符串）+ `retainCopies`；
  Shell 需 `executor`（宿主机）或 `containerName` + `command`（容器）+ `script`；
  日志清理需 `scopes:['website']`
- `POST /backups/search`：`{page:1,pageSize:50}` → `{total,items:[{id,name,type,backupPath}]}`
- `GET /toolbox/device/users` → `string[]`（仅用于选择，非强制）
- `POST /containers/list` `{}` → `[{name,state}]`，包含 running/exited
- `POST /containers/users` `{name}` → `string[]`；停止容器为 `null`，按空列表处理
- `POST /alert/config/info` `{excludeTypes:[]}` → `[{id,type,title,status,config,…}]`；
  客户端只保留 `status === 'Enable'` 且 `type !== 'common'` 的 `id/type/title`，
  `config` 可能含密码/密钥，解析时直接丢弃

「运行中」只能由 `lastRecordStatus` 推导，任务自身的 `status` 不会变成 `Running`。
运行记录的日志整份返回，按 3 秒轮询刷新（状态离开 `Waiting`/`Running` 即停）。

## 3. 只改周期与内容（R5）

**没有专用周期端点。** `POST /cronjobs/update` 是整单更新，客户端必须：

1. 进入编辑页时 `load/info` 保存完整快照（含未知字段的 `raw`）；
2. 只改 `spec`（调度页）或该类型允许的内容字段（内容页）；
3. 提交前再次 `load/info`，除 `spec`/允许修改的字段外与快照不一致 →
   视为他人已修改，禁止提交，提示前往 Web 端；
4. 提交后再次 `load/info`，除允许修改的字段外任何变化 → 回读失败，不报成功。

允许修改的字段：

| 类型 | 调度页 | 内容页（创建/编辑） |
| --- | --- | --- |
| 网站备份 / 数据库备份 / 目录备份 | `spec` | 只读 |
| Shell | `spec` | `name`、`executor`、`script`、`scriptMode`、`command`、`containerName`、`user`、`timeout`、`retryTimes` |
| URL 访问（`curl`） | `spec` | `name`、`url`、`urlItems`、`timeout`、`retryTimes` |
| 网站备份（`website`） | `spec` | `name`、`website`、`downloadAccountID`、`sourceAccountIDs`、`retainCopies` |
| 日志清理（`cleanLog`） | `spec` | `name`、`scopes`（固定 `['website']`） |

所有可编辑类型的内容页还可修改告警字段：`alertCount`、`alertTitle`、
`alertMethod`、`alertTriggerMode`（见 §3.1）。

- URL 访问面板没有 method 字段，**只发 GET**；客户端不展示 GET/POST/HEAD。
- URL 访问支持一个或多个 `urlItems`，每项可带 `header`（User-Agent）；顶层 `url`
  必须按面板格式提交为各项 URL 的逗号拼接，否则保存后的回读校验会失败。
- 网站备份内容编辑只能选择已存在的备份目标，不新建存储、不改远程凭据。
- 数据库备份不开放新建和内容编辑，只有已有任务可改周期。
- Shell 只编辑面板 `scriptMode: 'input'` 的行内脚本；`library` / `select` 模式内容只读。
  宿主机模式提交 `executor` 并清空 `containerName`/`command`；容器模式提交
  `containerName` + `command` + `user`，`executor` 固定空字符串（实测容器执行不依赖它）。
  执行用户可为空，表示沿用面板默认身份。
- 日志清理只有网站日志一个范围；客户端不展示面板未提供的日志来源。
- 创建接口无 id 返回，创建后必须重新搜索列表回读定位。

### 3.1 告警（R9）

- 新建与内容编辑都提交 `dto.CronjobOperate` 的告警字段。关闭告警时提交
  `alertCount: 0`、`alertTitle: ''`、`alertMethod: ''`、`alertTriggerMode: 'failed'`。
- `alertTriggerMode` 只能是 `failed` / `success` / `both`（默认 `failed`）。
- `alertMethod` 是 `/alert/config/info` 中启用渠道 `id` 的逗号拼接。面板在
  `alertCount > 0` 时校验渠道归属与版本授权；社区版可能没有可用渠道，客户端读不到
  渠道时禁用告警开关并提示前往 1Panel Web 端配置，不猜测渠道类型。
- `alertCount` 取 1–30（与官方前端一致，默认 3）。`alertTitle` 由客户端按
  `计划任务-{类型}「{名称}」执行告警` 生成；名称变化时同步更新。
- 编辑时 `load/info` 的 `alertMethod` 可能是旧版渠道类型（`mail` / `webhook` 等）；
  客户端在渠道列表到达后映射为对应 `id`，映射不到的历史值不提交。
- 告警关闭后面板只把告警记录的 `send_count` 置 0，可能保留旧
  `alertTitle` / `alertMethod`；客户端不回读校验这两个字段。

## 4. 人类可读周期（`humanSchedule`）

上游只给 cron 表达式，**中文描述由客户端生成**（`src/core/cron/humanize.ts`）：

- 覆盖常见形态：`* * * * *`、`0 3 * * *`、`*/5 * * * *`、`0 3 * * 1`、`0 0 1 * *` 等；
- 无法解析时**回退为表达式本身**，不要显示"未知"；
- 与 `cronjobs/next` 的"下次执行时间"组合展示，二者不一致时以面板时间为准。

## 5. 规则

1. 启停开关即时生效：乐观切换 + 失败回滚 + Toast；任务运行中时开关置灰并展示「停止」。
2. 立即执行后：跳转或滑出执行历史，并开始对**该次记录**轮询日志，直到状态离开 `running`。
3. 删除：强提示弹窗（任务名 + "定时调度与关联执行记录将被清除且不可恢复"）。
   客户端删除固定发送 `cleanData:false, cleanRemoteData:false`。
4. 日志区复用 `LogStreamBox`，默认 200 行，支持复制；运行中自动追加。
5. 历史列表按开始时间倒序，点击某条展开其日志；切换记录要取消上一条的轮询。
6. 停止按钮使用所选/最新运行记录的 `id` 调 `/cronjobs/stop`；列表页停止前先查最近 7 天记录。
7. 记录列表必须带 7 天时间窗；不带时间窗的空结果不能当作「没有执行记录」。
8. 失败横幅/概览告警按 `lastRecordTime` 定位那一条记录；记录取不到时进入任务详情，
   不显示「无失败」。
9. 单次报告展示开始时间、耗时、状态、`message` 摘要、`targetPath`、原始日志；
   空日志显示「没有输出」，与加载失败区分。面板记录没有独立的触发方式/退出码字段
   （退出码可能出现在 `message` 文本里），客户端不展示推测值。
