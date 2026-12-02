# 契约 · 路由表（白名单）

来源：评审通过的 `hwpanel-mvp` 原型及其 `route` / `navigate`。本表是**唯一白名单**：表外路由不得注册。

## 变更

- 2026-11-27 / T01 / 初版；修正 07 子页缺导航边、08/09 别名不一致
- 2026-12-01 / T12 / “更多”拆为“设置”和独立“网站”，新增导航、概览与快捷入口设置
- 2026-12-02 / T14 / 按新版原型新增平面功能目录、日志、工具箱、任务创建编辑和 1panel-mcp

## 1. 表

| # | Expo Router 路径 | 原型 route | 底栏 | 来源 |
|---|---|---|---|---|
| 00 | `/` | `/` | 无 | 框架启动入口 |
| 01 | `/servers` | `/servers` | 无 | 启动 / 胶囊「查看全部面板」 |
| 02 | `/servers/connect` | `/servers/connect` | 无 | 01 的 `+`、空态按钮、设置页的「添加新面板」 |
| 03 | `/(tabs)/overview` | `/tabs/overview` | 固定 | 默认机启动 / 全部面板卡片点击 |
| 04 | `/(tabs)/overview/metrics/[tab]` | `/tabs/overview/metrics/:tab` | 无 | 03 五处下钻 |
| 05 | `/(tabs)/containers` | `/tabs/containers` | 可配置 | 功能页 / 概览快捷入口 |
| 06 | `/(tabs)/containers/[kind]/[id]` | `/tabs/containers/:kind/:id` | 无 | 05 卡片 / 日志 |
| 07a | `/(tabs)/apps` | `/tabs/apps` | 可配置 | 功能页 / 概览快捷入口 |
| 07b | `/(tabs)/apps/catalog/[appId]` | `/tabs/apps/catalog/:appId` | 无 | 07a 商店卡片 →**补边** |
| 07c | `/(tabs)/apps/catalog/[appId]/install` | `/tabs/apps/catalog/:appId/install` | 无 | 07b 底部主按钮 →**补边** |
| 07d | `/(tabs)/apps/tasks/[taskId]` | `/tabs/apps/tasks/:taskId` | 无 | 07c 提交 →**补边** |
| 07e | `/(tabs)/apps/installed/[id]` | `/tabs/apps/installed/:instanceId` | 无 | 07a 已安装卡片 →**补边** |
| 08a | `/(tabs)/tasks` | `/tabs/tasks` | 可配置 | 功能页 / 概览快捷入口 |
| 08b | `/(tabs)/tasks/[taskId]` | `/tabs/tasks/:taskId` | 无 | 08a 卡片（原型别名 `subpage-task-detail`） |
| 08c | `/(tabs)/tasks/new` | `/tabs/tasks/new` | 无 | 08a「新建任务」 |
| 08d | `/(tabs)/tasks/[taskId]/edit` | `/tabs/tasks/:taskId/edit` | 无 | 08b「编辑任务」 |
| 09a | `/(tabs)/website` | `/tabs/website` | 可配置 | 独立网站功能页 / 概览快捷入口 |
| 09b | `/(tabs)/website/[siteId]` | `/tabs/website/:siteId` | 无 | 09a 卡片 |
| 09c | `/(tabs)/features` | `/tabs/features` | 无 | 概览快捷入口「全部功能」 |
| 09d | `/(tabs)/logs` | `/tabs/logs` | 可配置 | 日志中心 |
| 09e | `/(tabs)/logs/ssh` | `/tabs/logs/ssh` | 无 | SSH 登录日志 |
| 09f | `/(tabs)/toolbox` | `/tabs/toolbox` | 可配置 | 工具箱 |
| 09g | `/(tabs)/toolbox/clean` | `/tabs/toolbox/clean` | 无 | 磁盘清理 |
| 09h | `/(tabs)/toolbox/ssh` | `/tabs/toolbox/ssh` | 无 | SSH 服务设置 |
| 09i | `/(tabs)/toolbox/fail2ban` | `/tabs/toolbox/fail2ban` | 无 | Fail2ban 黑白名单 |
| 09j | `/(tabs)/ai` | `/tabs/ai` | 可配置 | AI 应用 |
| 09k | `/(tabs)/ai/mcp` | `/tabs/ai/mcp` | 无 | 模型与 `1panel-mcp` |
| 09l | `/(tabs)/website/manage` | `/tabs/website/manage` | 无 | 网站列表、详情管理页的「管理网站与证书」 |
| 10 | `/(tabs)/settings` | `/tabs/settings` | 固定 | 固定设置 Tab |
| 11 | `/(tabs)/settings/nav` | `/tabs/settings/nav` | 无 | 10 的「底部导航」 |
| 12 | `/(tabs)/settings/overview` | `/tabs/settings/overview` | 无 | 10 的概览默认视图 / 展示内容 |
| 13 | `/(tabs)/settings/quick-entries` | `/tabs/settings/quick-entries` | 无 | 10 的「快速入口」 |

## 2. 导航实现

- 每个 Tab 是独立 `Stack`（`app/(tabs)/<tab>/_layout.tsx`），Tab 内页面 push 到自己的栈，返回不会跨 Tab。
- 底栏用自定义 `TabBar`：`概览` 与 `设置` 固定显示，容器/应用/任务/网站/日志/工具箱/AI 可选，功能页最多 3 个；当前路由不在可见 Tab 根页时隐藏。
- 参数类型用 `expo-router` 的 typed routes；`[tab]` 只允许 `cpu|memory|disk|network|processes`，`[kind]` 只允许 `container|compose`。

## 3. 弹层（不算路由）

| id | 类型 | 归属 |
|---|---|---|
| `sheet-server-switcher` | BottomSheet | 03 胶囊 |
| `sheet-theme-picker` | BottomSheet | 10 |
| `sheet-polling-interval` | BottomSheet | 10 |
| `sheet-container-actions` | BottomSheet | 05 |
| `sheet-app-upgrade` | BottomSheet | 07e |
| `modal-delete-server` | CenterDialog | 01 |
| `modal-captcha` / `modal-mfa` | CenterDialog | 02 |
| `modal-delete-container` / `modal-delete-compose` / `modal-rebuild-compose` | CenterDialog | 05·06 |
| `modal-delete-task` | CenterDialog | 08 |
| `modal-app-uninstall` | CenterDialog | 07e |

所有 danger/warning 弹窗经 `useDangerConfirm()`，参数见 PRD §4.8 表。

## 4. 禁止

- 无 `/terminal`、`/files`、`/websites/new`、`/websites/:id/edit`、`/containers/new`、`/compose/new`。
- SSH 页面仅允许服务状态与启停；不得注册主机终端、容器 Exec 或任意文件浏览路由。
- 路由白名单由 `src/core/scope` 与 `scripts/check-scope.mjs` 守护：扫描 `app/**` 实际路由文件与
  `router.push/replace` / `pathname:` 的静态字符串，出现表外路径即失败。
