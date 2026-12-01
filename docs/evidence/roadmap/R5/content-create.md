# R5 · 任务内容创建 / 编辑取证

- 环境：1Panel `v2.5.1`，Ubuntu 24.04 arm64（OrbStack 一次性实例），API-Key 鉴权（管理员）
- 日期：2026-12-01
- 脱敏：未记录 Key、Token、密码；任务与站点均为一次性测试数据

## 1. 创建 URL 访问任务

```
POST /cronjobs
{"name":"r5-url-form","type":"curl","spec":"*/15 * * * *",
 "url":"http://127.0.0.1/health",
 "urlItems":[{"url":"http://127.0.0.1/health","header":""}],
 "executor":"local","timeout":30,"retryTimes":1,"retainCopies":1,"ignoreErr":false}
```

→ `{"code":200,"message":"success","data":null}`。创建响应不带 id；需重新搜索列表取 id。

`load/info` 读回：

```json
{
  "id": 7,
  "name": "r5-url-form",
  "type": "curl",
  "spec": "*/15 * * * *",
  "specCustom": false,
  "executor": "local",
  "url": "http://127.0.0.1/health",
  "urlItems": [{"url": "http://127.0.0.1/health", "header": ""}],
  "retainCopies": 1,
  "retryTimes": 1,
  "timeout": 30,
  "ignoreErr": false
}
```

- `dto.CronjobURL` 只有 `url` 与 `header`（header 的说明是 User-Agent）；
  **没有 method 字段，面板 URL 访问只发 GET**。原型中的 GET/POST/HEAD 选择无法实现，
  客户端不展示方法选择，也不伪造。
- `url` 与 `urlItems[0].url` 都存了地址，编辑时必须同时更新；`header` 原样保留。
- `retainCopies` 最小 1，`timeout` 最小 1（校验按 min 标签生效）。

编辑内容（只改 URL）：

```
POST /cronjobs/update
<load/info 完整对象，url 与 urlItems[0].url 改成 http://127.0.0.1/health?r5=form>
```

读回逐键差异：`["url", "urlItems"]`，其他字段不变。

## 2. 创建网站备份任务

```
POST /cronjobs
{"name":"r5-web-form","type":"website","spec":"0 2 * * *",
 "website":"demo.local","sourceAccountIDs":"1","downloadAccountID":1,
 "retainCopies":2,"timeout":3600,"executor":"local"}
```

→ success；`load/info` 读回：

```json
{
  "id": 8,
  "type": "website",
  "spec": "0 2 * * *",
  "executor": "local",
  "website": "demo.local",
  "sourceAccountIDs": "1",
  "downloadAccountID": 1,
  "retainCopies": 2,
  "timeout": 3600
}
```

- `sourceAccountIDs` 是**字符串**，单账号时为账号 id 的十进制文本；
  `downloadAccountID` 是整数。两者都指向同一个已存在的备份账号。
- 编辑内容（只改保留份数 2 → 4）：读回差异 `["retainCopies"]`，其他字段不变。

## 3. 备份目标

```
POST /backups/search
{"page":1,"pageSize":50}
```

```json
{
  "total": 1,
  "items": [
    {"id": 1, "name": "localhost", "type": "LOCAL", "isPublic": false,
     "backupPath": "/opt/1panel/backup", "createdAt": "2026-11-30T15:34:34+08:00"}
  ]
}
```

客户端只读取 `id/name/type/backupPath`，**不读取 `accessKey`/`credential`/`vars`**。
表单只能选择已存在的目标，不提供新建存储；远程目标的凭据不进入客户端。

## 4. 结论

1. 新建与内容编辑都走 `/cronjobs` / `/cronjobs/update` 整单接口；响应无 id，创建后必须回读定位。
2. URL 内容编辑只允许改 `url`/`urlItems`（保留 `header`）；网站备份只允许改
   `website`/`downloadAccountID`/`sourceAccountIDs`/`retainCopies`。
3. 面板无 URL 方法字段；客户端不展示 GET/POST/HEAD。
4. 数据库备份不开放新建（原型决定）；已有数据库任务只在调度页改周期。
