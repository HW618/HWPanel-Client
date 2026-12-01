# overview

单机概览与五维下钻（T06/T07，`docs/tasks.md`）。

- `api/overview.ts`：`/dashboard/base`、`/dashboard/current`、`/dashboard/current/top/*` 的取数；
  queryKey 一律以 `serverId` 开头。
- `api/parse.ts`：v2.5.1 字段适配（`contracts/api/monitor.md` §2 实测）。
- `api/history.ts`：`/hosts/monitor/setting|search`（1h/6h/24h；网络 KB/s → B/s）。
- `api/processStream.ts`：`GET /process/ws`，发 `{"type":"ps"}` 收 `PsProcessData[]`。
- `hooks/useServerSnapshot.ts`：记录 → 会话 → 主机/快照查询；轮询门控见
  `src/core/query/polling.ts`（前台 + 页面可见，恢复即拉一次）。`net` 参数复用同一套
  信任/鉴权策略按网卡取快照。
- `hooks/useOverviewData.ts`：在快照基础上追加进程 Top5 与排序。
- `hooks/useProcessStream.ts`：进程流开/关与断线提示；离开页面即关闭。
- `hooks/useTransferRates.ts`：累计字节计数器 → 上下行/读写速率；`resetKey` 在切换网卡时
  重置基线，避免跨网卡差值造成尖峰。
- `chart.ts`：折线/面积路径与触摸命中索引（纯函数）。
- `components/*`：顶部切换胶囊、主机摘要、三环资源卡、网络/磁盘 I/O 卡、进程 Top5、
  下钻明细卡（CPU 每核 / 内存拆分 / 磁盘挂载 / 网卡选择 / 进程表）、趋势图与 1h/6h/24h。
- `screens/OverviewScreen.tsx`：概览编排；三环与卡片点击进入 `overview/metrics/[tab]`。
- `screens/MetricDrilldownScreen.tsx`：五 Tab 下钻；历史区分加载 / 未开启监控 / 区间无数据 / 首次加载失败可重试（保留上方实时指标）。

只读：进程卡与进程表不带任何结束进程入口（AC-03.2 / AC-08）。
