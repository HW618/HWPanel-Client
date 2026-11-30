# 契约 · 概览与监控

服务：`/api/v2`（`agent/router/ro_dashboard.go`、`ro_host.go`、`ro_process.go`）

## 变更

- 2026-11-27 / T06·T07 / 初版，端点已核实，响应字段待回填
- 2026-11-30 / T06 / **v2.5.1 实测回填**：`current` 字段、`diskData` 元素、Top5 走 `/dashboard/current/top/*`、`base` 字段
- 2026-11-30 / T07 / **U5 结案**：`/process/ws` 为完整只读进程列表唯一来源；补 `monitor/search` 采样字段与 WS 协议

## 1. 端点

| 标记 | 方法 | 路径 | 用途 |
|---|---|---|---|
| ✅ | GET | `/dashboard/base/:ioOption/:netOption` | 主机摘要（hostname/os/uptime/版本） |
| ✅ | GET | `/dashboard/current/:ioOption/:netOption` | 实时指标（CPU/内存/负载/网络/磁盘 IO） |
| ✅ | GET | `/dashboard/current/top/cpu` | 进程 Top5（按 CPU） |
| ✅ | GET | `/dashboard/current/top/mem` | 进程 Top5（按内存） |
| ✅ | GET | `/dashboard/base/os` | 操作系统信息 |
| ✅ | GET | `/hosts/monitor/setting` | **是否开启监控历史**（决定趋势图空态） |
| ✅ | POST | `/hosts/monitor/search` | 历史曲线（1h / 6h / 24h） |
| ✅ | GET | `/hosts/monitor/netoptions` | 网卡选项 |
| ✅ | GET | `/hosts/monitor/iooptions` | 磁盘/IO 选项 |
| ✅ | POST | `/process/listening` | 监听进程（下钻补充） |
| ✅ | GET | `/process/:pid` | 单进程详情 |
| ✅ | GET | `/process/ws` | 完整只读进程列表（WS，**U5 已结案**） |

`:ioOption` / `:netOption` 传 `all` 取全量；有具体网卡/磁盘时传其标识。

## 2. 实际返回字段（v2.5.1 实测）

`GET /dashboard/base/:io/:net`：

```
hostname, os, platform, platformVersion, prettyDistro,
kernelArch, kernelVersion, virtualizationSystem,
cpuCores, cpuLogicalCores, cpuMhz, cpuModelName, ipV4Addr,
appInstalledNumber, cronjobNumber, databaseNumber, websiteNumber, agentNumber,
currentInfo, quickJump, systemProxy
```

注意：**基础信息里没有主机运行时长**，`uptime` 在 `current` 里。

`GET /dashboard/current/:io/:net`：

```
cpuPercent / cpuUsedPercent / cpuTotal / cpuUsed / cpuDetailedPercent
load1 / load5 / load15 / loadUsagePercent
memoryTotal / memoryUsed / memoryAvailable / memoryUsedPercent / memoryCache / memoryShard
swapMemoryTotal / swapMemoryUsed / swapMemoryAvailable / swapMemoryUsedPercent
diskData, ioReadBytes, ioWriteBytes, ioReadTime, ioWriteTime, ioCount
netBytesSent, netBytesRecv
procs, topCPUItems, topMemItems
uptime, timeSinceUptime, runningTime, shotTime
gpuData, npuData, xpuData
```

`GET /dashboard/current/top/cpu` / `top/mem`：`data` 为 5 元素数组，
元素 `{name, pid, percent, memory(字节), cmd, user}`。**实测 `current` 响应里的
`topCPUItems` / `topMemItems` 为 null，Top5 必须走这两个端点。**

`diskData` 元素（实测）：

```
path, type, device, total, free, used, usedPercent,   // usedPercent 为浮点
inodesTotal, inodesUsed, inodesFree, inodesUsedPercent
```

根分区按 `path === "/"` 选取。

`GET /hosts/monitor/setting`：

```
monitorStatus: "Enable" | "Disable"
monitorInterval: "300"        // 秒，字符串
monitorStoreDays: 7
defaultIO, defaultNetwork
```

`POST /hosts/monitor/search`（body `{param, io, network, startTime, endTime}`，ISO 时间）：

```
data: [{ param: "base" | "io" | "network", value: [...] }]

base.value 元素:    { createdAt, cpu, memory, loadUsage, cpuLoad1, cpuLoad5, cpuLoad15 }
io.value 元素:      { createdAt, name, read(B/s), write(B/s), count, time }
network.value 元素: { createdAt, name, up(KB/s), down(KB/s) }   // 客户端 ×1024 转 B/s
```

`GET /hosts/monitor/netoptions`：`["all", "eth0", "lo", ...]`。

`GET /process/ws`（WS，握手同样带 API-Key 三头）：

- 客户端发送 `{"type":"ps"}`，服务端回一帧 JSON 数组；
- 元素 `PsProcessData`：`PID, name, username, status, cpuValue, rssValue(字节), cmdLine, ...`；
- 结束进程等写端点不属于一期，客户端不得调用（AC-08）。

**没有面板版本号**——版本在 `POST /settings/search` 的 `systemVersion`（实测 `v2.5.1`）。

## 2.1 客户端类型

```ts
export interface HostSummary {
  hostname: string; os: string; platformVersion?: string;
  kernelArch: string; kernelVersion: string;
  cpuCores: number; cpuLogicalCores: number; cpuModelName: string;
  uptimeSeconds: number;            // ← 来自 /dashboard/current 的 uptime
  panelVersion?: string;            // ← 来自 /settings/search 的 systemVersion
}

export interface ResourceSnapshot {
  cpuPercent: number;
  cpuDetailedPercent: number[];     // 每逻辑核心 0–100
  load: { l1: number; l5: number; l15: number };
  memory: { total: number; used: number; percent: number;
            available: number; cache: number; shard: number };
  swap:   { total: number; used: number; percent: number };
  disks:  DiskRow[];                // 元素字段见 §2 diskData
  io:     { readBytes: number; writeBytes: number };
  net:    { sent: number; recv: number };
  uptimeSeconds: number;
}

export interface ProcessRow {       // Top5（/dashboard/current/top/*）
  pid: number; name: string; user?: string;
  cpuPercent: number; memMB: number;
}

export interface ProcessInfo {      // 全量（/process/ws）
  pid: number; name: string; user?: string; status?: string;
  cpuPercent: number; memMB: number;
}

export type MetricTab = 'cpu' | 'memory' | 'disk' | 'network' | 'processes';
export type HistoryRange = '1h' | '6h' | '24h';
```

## 3. 规则

1. **轮询只打 `/dashboard/current/*`**，`/dashboard/base/*` 仅在进入页面/手动刷新时打一次。
2. 轮询门控：前台 && 当前页 ∈ {概览, 下钻}；离开即停，回来先打一次再恢复定时（AC-03.3）。
3. 阈值着色一律读 `domain/thresholds.md`，不在组件里写数字。
4. 历史为空：先看 `monitor/setting`。未开启 → 空态文案"当前面板未开启监控历史记录，请前往 1Panel Web 端开启"；已开启但无数据 → "所选时间段暂无数据"。两者文案不同。
5. 进程下钻**只读**：契约层面不提供任何 stop/kill 端点，UI 不得出现相关按钮（AC-03.2 / AC-08）。
6. 单位与格式化：速率/容量的人类可读转换在 `src/core/format` 统一实现，双端一致；数值必须 `tabular-nums`。

## 4. 未决

- **U5 已结案（2026-11-30，v2.5.1 实测）**：`/process/ws` 是完整只读进程列表的唯一来源；
  `PanelTransport.openWebSocket` 复用同一套 header/CSRF/信任策略。
- **U4 进展**：`/dashboard/base/os` 已核实只返回 `os/platform/platformFamily/kernelArch/kernelVersion/diskSize`，**不含面板版本**。候选是 `POST /settings/search`，待真实面板确认。见 `auth.md` §5。
