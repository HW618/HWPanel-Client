# overview

单机概览（T06，`docs/tasks.md`）。

- `api/overview.ts`：`/dashboard/base`、`/dashboard/current`、`/dashboard/current/top/*` 的取数；
  queryKey 一律以 `serverId` 开头。
- `api/parse.ts`：v2.5.1 字段适配（`contracts/api/monitor.md` §2 实测）。
- `hooks/useOverviewData.ts`：记录 → 会话 → 主机/快照/进程查询；轮询门控见
  `src/core/query/polling.ts`（前台 + 页面可见，恢复即拉一次）。
- `hooks/useTransferRates.ts`：累计字节计数器 → 上下行/读写速率。
- `components/*`：顶部切换胶囊、主机摘要、三环资源卡、网络/磁盘 I/O 卡、进程 Top5、
  切换服务器 Sheet。
- `screens/OverviewScreen.tsx`：页面编排；下钻入口属 T07，这里不注册。

只读：进程卡不带任何结束进程入口（AC-03.2）。
