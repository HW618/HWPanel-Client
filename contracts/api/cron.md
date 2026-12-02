# 契约 · 计划任务

服务：`/api/v2/cronjobs`（`agent/router/ro_cronjob.go`）

## 变更

- 2026-11-27 / T11 / 初版，端点已核实，响应字段待回填
- 2026-11-30 / T11 / 实机与上游源码回填：列表/启停/执行/停止/删除/记录请求体，
  记录状态与「运行中」判定，`/records/log` 返回纯文本
- 2026-12-02 / T14 / 对齐 v2.5.1 新建、编辑、13 种类型、用户、脚本、重试和报警

## 1. 端点

| 标记 | 方法 | 路径 | 用途 |
|---|---|---|---|
| ✅ | POST | `/cronjobs/search` | 任务列表 |
| ✅ | POST | `/cronjobs` | 新建任务 |
| ✅ | POST | `/cronjobs/update` | 更新任务 |
| ✅ | GET | `/cronjobs/capabilities` | 面板能力（**客户端一期不调用**） |
| ✅ | POST | `/cronjobs/load/info` | 任务详情 |
| ✅ | POST | `/cronjobs/status` | 启用 / 禁用 |
| ✅ | POST | `/cronjobs/handle` | 立即执行 |
| ✅ | POST | `/cronjobs/stop` | 停止运行中的任务 |
| ✅ | POST | `/cronjobs/del` | 删除 |
| ✅ | POST | `/cronjobs/search/records` | 执行历史（需时间窗） |
| ✅ | POST | `/cronjobs/records/log` | 单次执行日志 |
| ✅ | POST | `/cronjobs/next` | 下次执行时间 |
| ✅ | POST | `/websites/options` | 网站任务可选对象 |
| ✅ | GET | `/apps/installed/list` | 应用任务可选对象 |
| ✅ | GET | `/databases/db/item/{type}` | 数据库任务可选对象 |

未列入的（导入导出、分组、清理记录）仍禁止调用。

### 1.1 新建/更新关键字段

`POST /cronjobs` 与 `POST /cronjobs/update` 使用同一 DTO。客户端只发送当前类型所需字段：

- 通用：`name`、`type`、`groupID`、`specCustom`、`spec`、`retryTimes`、`timeout`、
  `ignoreErr`、`user`、`containerName`、`alertCount`、`alertTitle`、`alertMethod`、
  `alertTriggerMode`。
- Shell：`executor`、`scriptMode`、`script`、`command`。`scriptMode` 为
  `input` 或 `path`；`executor` 支持 `sh`、`bash`、`python`、`python3` 和自定义命令。
- 备份类：`sourceAccountIDs`（逗号连接的 ID）、`downloadAccountID`、`retainCopies`。
  备份账号选项来自 `GET /backups/options`；新建与编辑页只展示当前面板实际返回的账号。
- 网站/应用/数据库/目录：分别使用 `website`、`appID`、`dbType`+`dbName`、
  `sourceDir`+`isDir`。多个对象按官方页面以逗号连接。
- 网站、应用与数据库对象由面板选项接口加载并多选，客户端不要求用户手填内部 ID。
  网站选项响应为 `{id,primaryDomain,alias}[]`；应用为 `{id,key,name}[]`；
  数据库为 `{id,from,database,name}[]`。新建页支持官方 `all` 值，切换数据库类型时
  重新加载对应列表并清空此前类型下的选择。
- Curl：`urlItems: Array<{url, header}>`；`header` 是 User-Agent。
- 快照：`snapshotRule.withImage`、`snapshotRule.ignoreAppIDs`。
- 清理日志：`scopes: ['website']`，当前 v2.5.1 不提供其他 scope。
- 磁盘清理、NTP、IP 组同步：沿用官方默认 payload，不增加客户端自创字段。

`retryTimes` 新建默认 3，允许 0。`timeout` 默认 3600 秒且最小 1。
关闭报警时发送 `alertCount: 0`；开启时 `alertCount` 是每日最多通知次数，范围 1–30，
默认 3。`alertTriggerMode` 仅允许 `failed`、`success`、`both`。

报警通道按面板实际返回的配置使用。社区版默认可用的官方通道为邮件、Bark 和自定义 Webhook；
企业微信、钉钉、飞书与短信只有在当前面板实际返回对应配置时才展示。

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
  message: string;
  intervalMs: number;         // 面板 interval（毫秒）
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
- `GET /backups/options`：→ `{id,name,type}[]`（任务备份账号与默认下载位置）

「运行中」只能由 `lastRecordStatus` 推导，任务自身的 `status` 不会变成 `Running`。
运行记录的日志整份返回，按 3 秒轮询刷新（状态离开 `Waiting`/`Running` 即停）。

## 3. 人类可读周期（`humanSchedule`）

上游只给 cron 表达式，**中文描述由客户端生成**（`src/core/cron/humanize.ts`）：

- 覆盖常见形态：`* * * * *`、`0 3 * * *`、`*/5 * * * *`、`0 3 * * 1`、`0 0 1 * *` 等；
- 无法解析时**回退为表达式本身**，不要显示"未知"；
- 与 `cronjobs/next` 的"下次执行时间"组合展示，二者不一致时以面板时间为准。

## 4. 规则

1. 启停开关即时生效：乐观切换 + 失败回滚 + Toast；任务运行中时开关置灰并展示「停止」。
2. 立即执行后：跳转或滑出执行历史，并开始对**该次记录**轮询日志，直到状态离开 `running`。
3. 删除：强提示弹窗（任务名 + "定时调度与关联执行记录将被清除且不可恢复"）。
   客户端删除固定发送 `cleanData:false, cleanRemoteData:false`。
4. 日志区复用 `LogStreamBox`，默认 200 行，支持复制；运行中自动追加。
5. 历史列表按开始时间倒序，点击某条展开其日志；切换记录要取消上一条的轮询。
6. 停止按钮使用所选/最新运行记录的 `id` 调 `/cronjobs/stop`；列表页停止前先查最近 7 天记录。
