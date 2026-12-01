# R4 · SSH 登录日志 取证

- 环境同 [`panel-logs.md`](./panel-logs.md)。该一次性实例未安装 sshd，无法制造真实登录行。

## 1. 请求

```
POST /hosts/ssh/log
{"page":1,"pageSize":5,"Status":"All"}
```

```json
{"code":200,"message":"","data":{"total":0,"items":null}}
```

`Status` 必填，枚举 `Success | Failed | All`；`page`/`pageSize` 必填。
`items:null` 与 `total:0` 一律按「确实无记录」处理，不是错误。

## 2. 响应字段（上游 v2.5.1 `agent/app/dto/ssh.go`）

```go
type SSHHistory struct {
    Date     time.Time `json:"date"`
    DateStr  string    `json:"dateStr"`
    Area     string    `json:"area"`
    User     string    `json:"user"`
    AuthMode string    `json:"authMode"`
    Address  string    `json:"address"`
    Port     string    `json:"port"`
    Status   string    `json:"status"`
    Message  string    `json:"message"`
}
```

字段语义已从上游源码核实；本实例没有真实行，**首次拿到有数据的实例后需回填样例**。
客户端只保留 `dateStr/area/user/authMode/address/port/status`，
`message` 可能含上游错误 key，不展示。

## 3. 与 SSH 设置复用

`/hosts/ssh/log` 与 SSH 设置页的数据源一致；R7 的「登录记录」直接复用本切片的读取与状态模型，
不另建端点。
