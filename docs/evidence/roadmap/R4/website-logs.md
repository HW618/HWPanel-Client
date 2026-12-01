# R4 · 网站错误 / 访问日志 取证

- 环境同 [`panel-logs.md`](./panel-logs.md)，测试站点 `demo.local`（id=1）。

## 1. 读取

```
POST /websites/log/search
{"id":1,"logType":"access.log","page":1,"pageSize":50}
```

```json
{
  "enable": true,
  "content": "192.168.139.3 - - [01/Dec/2026:23:02:08 +0800] \"GET / HTTP/1.1\" 200 707 \"-\" \"curl/8.7.1\" \"-\"",
  "end": true,
  "path": "/opt/1panel/www/sites/demo.local/log/access.log"
}
```

`logType` 只允许 `access.log` / `error.log`；其他值返回：

```
{"code":400,"message":"Bad request: Key: 'WebsiteLogSearchReq.LogType' Error:Field validation for 'LogType' failed on the 'oneof' tag","data":null}
```

站点不存在（id=9999）：`{"code":500,"message":"Internal server error: record not found","data":null}`。

## 2. 分页方向（关键）

`page` 从**文件头**开始，`content` 是正序文本；`end:true` 表示该页已到文件末尾。
用 `pageSize=2` 连续请求：

| page | content | end |
| --- | --- | --- |
| 1 | 最早 2 行 | false |
| 2 | 第 3–4 行 | false |
| 3 | 最新 2 行 | true |
| 4 | 空 | true |

`page=0` / 负数返回空内容。因此**不能直接拿 page 1 当 Tail**。
客户端「末段」策略：先用 500 行/页探测末尾页（指数探测 + 二分），再从该页向上加载；
探测次数有上限，超限时明确提示「只显示已读取范围」，不冒充 Tail。

## 3. 未采集

`POST /websites/log/operate {"id":1,"logType":"access.log","operate":"disable"}` 后：

```json
{"enable": false, "content": "", "end": false, "path": ""}
```

→ 「未采集」。重新 `operate:"enable"` 后恢复 `enable:true` 与 `path`。
客户端 R4 只读，不提供关闭/清空日志入口。

## 4. 状态码

访问日志行内的状态码位于请求行之后（`"GET / HTTP/1.1" 200 707`）；错误日志没有状态码。
行首 IP（如 `192.168.…`）也含三位数字，统计状态码时必须锚定引号后的字段，
不能取行内第一个三位数。
