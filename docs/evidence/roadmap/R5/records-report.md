# R5 · 执行记录与单次报告取证

- 环境：1Panel `v2.5.1`，Ubuntu 24.04 arm64（OrbStack 一次性实例），API-Key 鉴权（管理员）
- 日期：2026-12-01
- 脱敏：未记录 Key、Token、密码；测试任务与记录在验证后已删除

## 1. 记录列表

```
POST /cronjobs/search/records
{"cronjobID":6,"page":1,"pageSize":10,
 "startTime":"2026-11-24T00:00:00.000Z","endTime":"2026-12-03T00:00:00.000Z","status":""}
```

成功记录（`demo-echo`）：

```json
{
  "id": 2,
  "cronjobID": 1,
  "taskID": "3c8e22aa-de61-4237-81ff-9577e50aac04",
  "startTime": "2026-12-01 03:00:00",
  "records": "",
  "status": "Success",
  "message": "",
  "targetPath": "",
  "interval": 122,
  "file": ""
}
```

失败记录（一次 `echo boom; exit 3` 的 Shell 任务）：

```json
{
  "id": 4,
  "cronjobID": 6,
  "startTime": "2026-12-01 23:33:24",
  "status": "Failed",
  "message": "stdout: boom\n, err: exit status 3",
  "records": "",
  "targetPath": "",
  "interval": 1236,
  "file": ""
}
```

- `interval` 是本次执行耗时（毫秒）；`message` 是失败摘要（stdout/stderr 合并）。
- `records` 在本次样例为空；备份类任务可能返回结果摘要，客户端只按字符串展示。
- `targetPath` 是备份产物的路径，可能为空。
- 列表**必须带时间窗**：同一 `cronjobID` 不传 `startTime`/`endTime` 时返回
  `{total:0,items:null}`，会被误读成「没有记录」。客户端固定传最近 7 天。
- 连续执行两次后列表只保留了最新一条记录（`total:1`）；客户端不假设历史一定齐全，
  从告警进入时按 `startTime` 精确定位，找不到就退回任务详情。

## 2. 单次日志

```
POST /cronjobs/records/log
{"id": 4}
```

→ `{"code":200,"message":"","data":""}`。本次失败样例脚本输出已写入记录的 `message`，
日志文件为空；成功样例同样为空。客户端把空字符串显示为「该记录没有输出」，
不能据此判断任务未执行。

## 3. 面板时区与下次执行

`/cronjobs/next` 返回 `YYYY-MM-DD HH:mm:ss`（面板本地时区），客户端只展示、不换算。

## 4. 客户端规则

1. 报告页只读取上述字段；`message` 作为错误摘要/结果摘要展示，`interval` 作为耗时。
2. 日志为空与日志加载失败必须区分：空字符串是成功响应。
3. 运行中记录每 3 秒刷新；离开 `Waiting`/`Running` 后停止轮询。
4. 概览/列表的失败入口必须指向**那一条**记录（按 `startTime` 匹配
   `lastRecordTime`），不能用最新记录代替。
5. 记录列表接口失败时显示「无法读取」，不得显示「没有失败」。
