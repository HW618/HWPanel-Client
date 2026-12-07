# R5 · 只改周期（整单更新）取证

- 环境：1Panel `v2.5.1`，Ubuntu 24.04 arm64（OrbStack 一次性实例），API-Key 鉴权（管理员）
- 日期：2026-12-01
- 脱敏：未记录 Key、Token、密码；任务名与路径为本次一次性测试数据

## 1. 端点与请求

面板**没有**只更新周期的端点（上游 swagger 中 `dto.CronjobSpec` 只用于 `/cronjobs/next`）。
唯一写路径是整单更新：

```
POST /cronjobs/load/info
{"id": 1}
```

→ `data` 是完整的 `dto.CronjobOperate` 对象（含 `spec`、`specCustom`、各类型专属字段与未在
创建时传的默认字段）。

```
POST /cronjobs/update
<load/info 返回的完整对象，仅把 spec 改为新值>
```

响应 `{"code":200,"message":"success","data":null}`。`/cronjobs/update` 校验
`name`/`spec`/`type` 必填，`timeout` 必须 ≥ 1（即使请求里不带也会按 `min` 校验失败）。

## 2. 逐类型前后读回

做法：`load/info` 保存完整对象 → 只改 `spec` → `update` → 再 `load/info` → 逐键比较。

| 类型 | 测试任务 | 原 spec → 新 spec | 读回差异键 |
| --- | --- | --- | --- |
| Shell | 已存在的 `demo-echo` | `0 3 * * *` → `0 4 * * *` | 仅 `spec` |
| 网站备份 | `r5-web-check`（站点 `demo.local`，备份账号 1，保留 3 份） | `0 5 * * *` → `5 5 * * *` | 仅 `spec` |
| 目录备份 | `r5-dir-check`（`/opt/1panel/www/sites/demo.local`，保留 2 份） | `0 6 * * *` → `10 6 * * *` | 仅 `spec` |
| 数据库备份 | `r5-db-check`（`mysql` / `hwp_probe`，保留 2 份） | `0 7 * * *` → `20 7 * * *` | 仅 `spec` |
| URL 访问 | `r5-url-check`（`http://127.0.0.1`） | 不变（只验证内容更新，见 `content-create.md`） | — |

网站备份读回示例（节选，其他字段与更新前完全一致）：

```json
{
  "id": 2,
  "name": "r5-web-check",
  "type": "website",
  "spec": "5 5 * * *",
  "specCustom": false,
  "executor": "local",
  "website": "demo.local",
  "sourceAccountIDs": "1",
  "downloadAccountID": 1,
  "retainCopies": 3,
  "timeout": 3600
}
```

数据库备份读回示例（伪造库名也能创建，仅用于字段保留验证；验证后已删除）：

```json
{
  "id": 5,
  "type": "database",
  "spec": "20 7 * * *",
  "dbType": "mysql",
  "dbName": "hwp_probe",
  "sourceAccountIDs": "1",
  "downloadAccountID": 1,
  "retainCopies": 2,
  "timeout": 3600
}
```

## 3. 下次执行

```
POST /cronjobs/next
{"spec": "0 3 * * *"}
```

```json
["2026-12-02 03:00:00", "2026-12-03 03:00:00", "2026-12-04 03:00:00",
 "2026-12-05 03:00:00", "2026-12-06 03:00:00"]
```

面板按自身时区返回 5 条；客户端只格式化展示，不自行推算 cron。

## 4. 结论与客户端约束

1. 只改周期 = `load/info` → 快照 → 修改 `spec` → 整单 `update`。
2. **必须原样回传 load/info 的所有字段**，包括客户端不认识的字段；不能只构造已知字段。
3. 提交前重新 `load/info`，与进入编辑页时的快照比较（忽略 `spec`）：不一致说明任务已被
   他人改动，禁止提交并提示前往 Web 端。
4. 提交后再次 `load/info`，逐键比较除 `spec` 外的字段；任何变化都视为回读失败，不能报成功。
5. 客户端计算新 spec 时只允许改周期；`specCustom` 原样保留。
