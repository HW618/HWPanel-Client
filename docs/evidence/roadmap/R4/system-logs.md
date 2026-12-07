# R4 · 主机 / Core / Agent 日志 取证

- 环境同 [`panel-logs.md`](./panel-logs.md)。
- 结论：v2.5.1 的系统日志由 `journalctl` 提供，**游标分页、最新在前、单次最多 500 行**。

## 1. 来源状态

```
GET /logs/system/status
```

```json
{
  "source": "journalctl",
  "version": "systemd 255 (255.4-1ubuntu8.18)",
  "keywordFilterSupported": true,
  "message": ""
}
```

`source` 为空或 `message` 非空代表该实例尚未采集/不可用，客户端显示「未采集」而不是「无记录」。
`GET /logs/system/files` 在 journalctl 模式下返回日期列表 `["2026-12-01","2026-11-30"]`；
不把它当文件路径使用。

```
GET /logs/system/services
```

```json
["1panel-agent.service","1panel-core.service","docker.service","cron.service", ...]
```

用于 Core/Agent 来源选择，以及主机日志的服务筛选依据。

## 2. 有界读取（游标）

```
POST /logs/system/read
{"pageSize":5}
```

```json
{
  "source": "journalctl",
  "items": [
    {
      "time": "2026-12-01 23:01:44",
      "priority": "6",
      "service": "1panel-agent.service",
      "message": "[GIN] 2026/12/01 - 23:01:44 | 200 | 1.97ms | 127.0.0.1 | POST \"/api/v2/websites/search\"",
      "raw": "{...}"
    }
  ],
  "hasMore": true,
  "nextCursor": "<opaque>"
}
```

- `pageSize` 合法范围 `1–500`；`501` → `code:400` 校验错误；`0` 按默认值处理。
- 下一页：把 `nextCursor` 原样放回请求体；`hasMore:false` 表示已到最早一行。
- 服务过滤：`{"pageSize":3,"service":"docker"}` 生效；`service` 传 `docker.service` 时该实例返回空，
  说明服务名匹配依赖 journalctl 字段，客户端**只传该实例 `services` 返回的字符串**。
- 关键词：`{"pageSize":3,"keyword":"1panel-core"}` 服务端生效；但本切片要求
  「关键词仅筛选已加载范围」，客户端仍做本地过滤，不发送 `keyword`。
- **安全**：`raw` 含完整 journal 字段（命令行、环境变量等），客户端解析层一律丢弃，
  只保留 `time/priority/service/message`，不进入 UI、日志或 query cache。
