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

## 4. Shell 与日志清理（2026-12-02 补充）

### 4.1 执行用户与容器

```
GET /toolbox/device/users
→ {"code":200,"data":["root","daemon","bin",…]}

POST /containers/list
{}
→ {"code":200,"data":[{"name":"1Panel-openresty-ZPJC","state":"running"},
                      {"name":"demo-api","state":"exited"},…]}

POST /containers/users
{"name":"1Panel-openresty-ZPJC"}
→ {"code":200,"data":["root","daemon",…,"ubuntu"]}
{"name":"demo-api"}   # 已停止容器
→ {"code":200,"data":null}
```

- 容器列表与面板自带选择器一致，包含已停止容器；停止容器的用户列表为 `null`，
  客户端按空列表处理并允许留空用户，不推断用户。
- 宿主机用户列表只用于选择，不写入其他字段。

### 4.2 宿主机 Shell

```
POST /cronjobs
{"name":"probe-shell-r8","type":"shell","spec":"0 4 * * *","specCustom":false,
 "executor":"bash","scriptMode":"input","script":"echo probe",
 "timeout":60,"retryTimes":0,"retainCopies":1,"alertCount":0}
```

→ success，无 id。`/cronjobs/search` 定位后 `load/info`：

```json
{"id":9,"type":"shell","spec":"0 4 * * *","executor":"bash",
 "scriptMode":"input","script":"echo probe","command":"","containerName":"",
 "user":"","timeout":60,"retryTimes":0,"retainCopies":1}
```

编辑脚本（`script` 改为 `echo updated`）后 `POST /cronjobs/update` 整单回传，
读回仅 `script` 变化，`executor`/`user`/`containerName`/`command` 保持。

### 4.3 容器 Shell

```
POST /cronjobs
{"name":"probe-shell-container","type":"shell","spec":"0 5 * * *","specCustom":false,
 "executor":"","scriptMode":"input","script":"echo container","command":"sh",
 "containerName":"1Panel-openresty-ZPJC","user":"root","timeout":60,"retryTimes":0}
```

→ success；`load/info` 原样保留 `containerName`、`command`、`user`、`executor:""`。
立即执行 `POST /cronjobs/handle {"id":12}`（约 8 秒后）：

```json
{"status":"Success","interval":116,"message":"","targetPath":""}
```

说明容器执行只依赖 `containerName` + `command` + `user`，`executor` 为空不影响。
客户端容器模式固定提交 `executor:""`，宿主机模式清空 `containerName`/`command`。

### 4.4 日志清理

```
POST /cronjobs
{"name":"probe-cleanlog","type":"cleanLog","spec":"0 6 * * *","specCustom":false,
 "scopes":["website"],"timeout":60,"retryTimes":0,"retainCopies":1,"alertCount":0}
```

→ success；`load/info`：

```json
{"id":11,"type":"cleanLog","spec":"0 6 * * *","scopes":["website"],
 "timeout":60,"retryTimes":0,"retainCopies":1}
```

- 面板 `CleanLogConfig` 只提供 `website` 一个范围；客户端不展示其他日志来源，
  新建/编辑固定提交 `scopes:["website"]`，不拼接面板未提供的值。
- 任务名称可改；面板前端默认名称为「清理日志」，客户端仅作新建时的默认值。

测试任务（id 9/10/11/12）已通过 `POST /cronjobs/del` 清理。

### 4.5 多个 URL 与 User-Agent（2026-12-03 复核）

```
POST /cronjobs
{"name":"hwpanel-probe-multiurl","type":"curl","spec":"0 3 * * *",
 "url":"http://127.0.0.1/health","urlItems":[
   {"url":"http://127.0.0.1/health","header":"probe-a"},
   {"url":"http://127.0.0.1/ready","header":"probe-b"}],
 "timeout":30,"retryTimes":2,"executor":"local","alertCount":0,
 "ignoreErr":false,"retainCopies":1}
```

→ success；`load/info` 保留两项 `urlItems` 及各自 `header`，并把顶层 `url`
拼成 `http://127.0.0.1/health,http://127.0.0.1/ready`。

用整单 `POST /cronjobs/update` 把 `header` 改为 `changed-a`/空、`url` 提交为
逗号拼接值后，读回 `urlItems` 与 `url` 一致；顶层 `url` 不能只提交第一项，
否则回读校验会把「保存后 `url` 与面板拼接值不一致」判为失败。
测试任务（id 13）已通过 `POST /cronjobs/del` 清理。

## 5. 结论

1. 新建与内容编辑都走 `/cronjobs` / `/cronjobs/update` 整单接口；响应无 id，创建后必须回读定位。
2. URL 内容编辑允许改 `url`/`urlItems` 与 `timeout`/`retryTimes`；`urlItems` 可多项，
   每项可带 `header`（User-Agent）；顶层 `url` 必须按面板格式提交为逗号拼接值。
3. 面板无 URL 方法字段；客户端不展示 GET/POST/HEAD。
4. 数据库备份不开放新建（原型决定）；已有数据库任务只在调度页改周期。
5. Shell 内容编辑允许改 `name`/`executor`/`script`/`scriptMode`/`command`/`containerName`/
   `user`/`timeout`/`retryTimes`；只支持面板的 `input` 脚本模式，库脚本与路径脚本只读。
6. 日志清理内容编辑只允许改 `name`，范围固定为网站日志。
