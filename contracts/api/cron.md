# 契约 · 计划任务

服务：`/api/v2/cronjobs`（`agent/router/ro_cronjob.go`）

## 变更

- 2026-11-27 / T11 / 初版，端点已核实，响应字段待回填
- 2026-11-30 / T11 / 实机与上游源码回填：列表/启停/执行/停止/删除/记录请求体，
  记录状态与「运行中」判定，`/records/log` 返回纯文本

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

未列入的（新建、更新、导入导出、分组、清理记录）**一期禁止调用**：一期不支持新建/编辑任务。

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
