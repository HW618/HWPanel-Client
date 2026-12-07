# R4 · 面板操作 / 登录日志 取证

- 环境：1Panel `v2.5.1`，Ubuntu 24.04 arm64（OrbStack 一次性实例），API-Key 鉴权（管理员）
- 日期：2026-12-01
- 脱敏：未记录 Key、Token、User-Agent 原值、完整日志；下表字段已截断/改写

## 1. 面板操作日志

```
POST /core/logs/operation
{"page":1,"pageSize":5}
```

响应 `data = { total, items }`，`items` 按时间倒序（page 1 为最新）。

单条（节选，已删去 `apiKeyID`/`apiKeyName`/`userAgent`/`latency`）：

```json
{
  "id": 55,
  "source": "toolbox",
  "user": "<admin>",
  "ip": "192.168.139.3",
  "path": "/toolbox/scan",
  "method": "post",
  "status": "Success",
  "message": "",
  "detailZH": "扫描系统垃圾文件",
  "detailEN": "scan System Junk Files",
  "createdAt": "2026-12-01T22:50:55.11371233+08:00"
}
```

请求字段（swagger `dto.SearchOpLogWithPage`）：`page`、`pageSize` 必填；`source`、`status`、
`operation`、`node` 可选。客户端只发送 `page`/`pageSize`，筛选在已加载范围做。

## 2. 面板登录日志

```
POST /core/logs/login
{"page":1,"pageSize":5}
```

响应同样是 `{ total, items }`，倒序。单条：

```json
{
  "id": 18,
  "ip": "192.168.139.3",
  "user": "<admin>",
  "address": "Intranet ",
  "agent": "curl/8.7.1",
  "status": "Success",
  "message": "",
  "createdAt": "2026-11-30T16:09:54.224137328+08:00"
}
```

登录失败样例 `status: "Failed"`、`message: "ErrAuth"`。`message` 是上游错误 key，
不直接展示；UI 只区分成功/失败。

## 3. 失败样例

```
POST /core/logs/operation  （错误 API-Key）
HTTP 200
{"code":401,"message":"API 接口密钥错误","data":null}
```

→ `PanelError.kind = auth`，不当作「无权限」或「无记录」。
