# 契约 · 路由表（白名单）

来源：评审通过的 `hwpanel-mvp` 原型及其 `route` / `navigate`。本表是**唯一白名单**：表外路由不得注册。

## 变更

- 2026-11-27 / T01 / 初版；修正 07 子页缺导航边、08/09 别名不一致
- 2026-12-01 / T12 / “更多”拆为“设置”和独立“网站”，新增导航、概览与快捷入口设置
- 2026-12-01 / R1 / 增加二期切片灰度：`sliceRoutes` + `publishedSlices`，未发布切片路由仍视为表外
- 2026-12-01 / R2 / `publishedSlices: ["R2"]`，放行 `/(tabs)/website/new` 与 `/(tabs)/website/[siteId]/rules/[ruleIndex]`
- 2026-12-01 / R3 / 追加 `R3`：`/(tabs)/website/[siteId]/domains`、`/(tabs)/website/certificates/[certId]`
- 2026-12-01 / R4 / 追加 `R4`：`/(tabs)/logs`、`/(tabs)/website/[siteId]/logs`；日志可作为可选 Tab / 快捷卡
- 2026-12-01 / R5 / 追加 `R5`：任务创建、调度、内容编辑、单次报告；调度/内容/报告均从 08b 进入
- 2026-12-02 / R6 / 追加 `R6`：工具箱扫描、清理确认、清理结果；入口在 R10 功能目录
- 2026-12-02 / R6 / 工具箱拆为入口页 `/toolbox` 与磁盘清理 `/toolbox/disk-clean`
- 2026-12-02 / R7 / 追加 `R7`：SSH 只读状态；登录记录复用日志中心 `ssh-login`
- 2026-12-02 / R7 / 追加 `/toolbox/fail2ban`：Fail2ban 黑/白名单与 SSH 服务启停；证据见 `contracts/api/fail2ban.md`
- 2026-12-02 / R8 / 追加 `R8`：AI 问答、AI 设置、调用记录；R9 写入试点未发布
- 2026-12-02 / R10 / 追加 `R10`：全部功能目录；概览首部固定入口，不占底栏
- 2026-12-21 / fix/nav-blank-container-detail / 导航语义收敛：Tab 根只能 `navigate` 到达（禁止 push/replace 造成第二个 Tabs 实例重影/空白）；全栈统一 `slide_from_right` + `bg.canvas` 场景背景；Tab 根内部视图由 query params 派生（如 apps 的 `mode`），页内切换同步写回 params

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
| 09a | `/(tabs)/website` | `/tabs/website` | 可配置 | 独立网站功能页 / 概览快捷入口 |
| 09b | `/(tabs)/website/[siteId]` | `/tabs/website/:siteId` | 无 | 09a 卡片 |
| 10 | `/(tabs)/settings` | `/tabs/settings` | 固定 | 固定设置 Tab |
| 11 | `/(tabs)/settings/nav` | `/tabs/settings/nav` | 无 | 10 的「底部导航」 |
| 12 | `/(tabs)/settings/overview` | `/tabs/settings/overview` | 无 | 10 的概览默认视图 / 展示内容 |
| 13 | `/(tabs)/settings/quick-entries` | `/tabs/settings/quick-entries` | 无 | 10 的「快速入口」 |
| 14 | `/(tabs)/logs` | `/tabs/logs` | 可配置 | 功能页 / 概览快捷入口 / 站点日志返回（R4） |
| 15 | `/(tabs)/website/[siteId]/logs` | `/tabs/website/:siteId/logs` | 无 | 09b 站点详情的「站点日志」（R4） |
| 16 | `/(tabs)/tasks/new` | `/tabs/tasks/new` | 无 | 08a 顶栏 `+`（R5；仅 URL 访问 / 网站备份） |
| 17 | `/(tabs)/tasks/[taskId]/schedule` | `/tabs/tasks/:taskId/schedule` | 无 | 08a/08b「编辑调度」（R5） |
| 18 | `/(tabs)/tasks/[taskId]/edit` | `/tabs/tasks/:taskId/edit` | 无 | 08b「编辑内容」（R5；仅 curl/website） |
| 19 | `/(tabs)/tasks/[taskId]/records/[recordId]` | `/tabs/tasks/:taskId/records/:recordId` | 无 | 08a 失败横幅 / 08b 执行记录 / 概览告警（R5） |
| 20 | `/toolbox` | `/toolbox` | 无 | 功能目录 `/features` 的工具箱入口（R6；R10 补入口） |
| 20a | `/toolbox/disk-clean` | `/toolbox` | 无 | 20「磁盘清理」；扫描、选择与预览（R6） |
| 21 | `/toolbox/clean/preview` | — | 无 | 20a 底部「预览清理」（R6） |
| 22 | `/toolbox/clean/result` | — | 无 | 21 确认清理成功后进入（R6） |
| 23 | `/toolbox/ssh` | `/toolbox/ssh` | 无 | 工具箱 / 功能目录「SSH 设置」（R7） |
| 24 | `/ai` | `/ai` | 无 | 功能目录「AI 问答」（R8） |
| 25 | `/ai/settings` | `/ai/settings` | 无 | 24 顶栏「AI 设置」（R8） |
| 26 | `/ai/audit` | `/ai/audit` | 无 | 24 顶栏「调用记录」（R8） |
| 27 | `/features` | `/features` | 无 | 概览首部「全部功能」；底栏/快捷卡只是捷径（R10） |
| 28 | `/toolbox/fail2ban` | `/toolbox/fail2ban` | 无 | 工具箱「Fail2ban」；黑/白名单与 SSH 防护（R7） |

## 2. 导航实现

- 每个 Tab 是独立 `Stack`（`app/(tabs)/<tab>/_layout.tsx`），Tab 内页面 push 到自己的栈，返回不会跨 Tab。
- 底栏用自定义 `TabBar`：`概览` 与 `设置` 固定显示，容器/应用/任务/网站/日志可选，功能页最多 3 个；当前路由不在可见 Tab 根页时隐藏。
- 参数类型用 `expo-router` 的 typed routes；`[tab]` 只允许 `cpu|memory|disk|network|processes`，`[kind]` 只允许 `container|compose`。
- Tab 根 `/(tabs)/<tab>` 是既存导航器实例的切换目标：到达它必须用 `router.navigate`（切 Tab 并回到该栈根、刷新 params），禁止 `push`/`replace`（会在根栈新建第二个 Tabs 实例，转场重影、偶发全屏空白、栈历史错乱）。栈内子页才用 `push`；栈内回根（保存/删除/切换服务器后）用 `navigate` 回根。例外仅限终结一次性流程的场景：连接成功后用 `dismissTo` 到概览根（回弹到既存 Tabs 实例或新建，避免返回键回到连接表单且不产生第二个实例）；创建完成后 `replace` 到新建子页（终结表单页）不在此列，回列表仍用 `navigate`。
- Tab 根内部视图由路由 params 派生时（如 `/(tabs)/apps` 的 `mode=store|installed`），不能只在首次挂载读取一次：页面直接以 params 派生视图，页内切换用 `router.setParams` 写回 params。这样 `navigate` 回根刷新 params 即可切换视图（应用安装完成后返回已安装列表即依赖此约定），重复导航同一目标也不会失效。
- 全栈转场统一：`animation: 'slide_from_right'` + `animationDuration` 取 `motion.duration.page`，每个 Stack 的 `contentStyle` 背景取 `bg.canvas`（Tabs 场景同样）。禁止平台默认动画——Android 默认 `slide_from_bottom` 会露出上页与灰色场景块，与横向 push 语义不一致。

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

- 无 `/terminal`、`/files`、`/ai`、`/websites/new`、`/websites/:id/edit`、`/containers/new`、`/compose/new`、`/tasks/new`。
- 路由白名单由 `src/core/scope` 与 `scripts/check-scope.mjs` 守护：扫描 `app/**` 实际路由文件与
  `router.push/replace/navigate` / `pathname:` 的静态字符串，出现表外路径即失败。

## 5. 二期切片灰度（R1 起）

二期路由在实现对应切片前**不进入白名单**。`src/core/scope/policy.json` 用两张表表达：

```json
{
  "allowedRoutes": ["…一期基线…"],
  "sliceRoutes": {
    "R2": ["/(tabs)/website/new", "…"],
    "R3": ["…"]
  },
  "publishedSlices": []
}
```

- `sliceRoutes` 只是候选：只有切片 id 出现在 `publishedSlices` 时，其路由才合并进有效白名单。
- 有效白名单 = `allowedRoutes` + 已发布切片的 `sliceRoutes`。
- 未发布切片的路由、路由文件或 `router.push` 目标都会让 `scope:check` 失败，提示
  `route belongs to unpublished slice Rxx`，确保一个 PR 不会顺带放开其他里程碑。
- 切片 PR 必须同时：更新 `contracts/**`、把切片加入 `publishedSlices`、补路由与范围回归测试；
  PR 描述写明「本切片允许、其他里程碑仍禁止」。
