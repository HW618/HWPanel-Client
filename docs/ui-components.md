# 设计系统组件映射表（T03）

实现位置：`src/core/ui`。导出汇总见 `src/core/ui/index.ts`。

`docs/design/design-spec.md` §6 用 `Hw*` 概念名描述组件桶；代码中统一使用裸组件名
（如 `Card`、`StatusChip`），下表给出两者的对应关系与实际令牌绑定。
业务卡片（`HwServerCard`、`HwWorkloadCard` 等）由后续切片在这些基础组件上组合，
不在 T03 内单独实现。

## 基础组件

| 组件 | 覆盖原型类型 | 核心绑定令牌 | 备注 |
| --- | --- | --- | --- |
| `Button`（`HwButton`） | `PrimaryButton`、`SecondaryButton`、`DangerButton`、`ActionRow` | `brand.primary/pressed`、`bg.surfaceSoft/Muted`、`status.danger/warning`、`text.onBrand/primary`、`radius.md`、`layoutConfig.touchTargetMin`、`motion.pressScale`、`opacity` | 变体 `primary/secondary/danger/warning/ghost`；`loading` 防抖，`disabled` 降透明度 |
| `IconButton`（`HwIconButton`） | `IconButton`、`BackButton` | `bg.pillGlass`、`radius.pill`、`layoutConfig.touchTargetMin`、`motion.pressScale` | 图标由调用方传入 |
| `Card`（`HwCard`） | `Card`、`FormCard`、`GroupedListCard` | `bg.surface`、`border.hairline`、`radius.lg`、`spacing.cardPadding`、`elevation.card` | 可点击时带按压缩放 |
| `StatusChip`（`HwStatusChip`） | `StatusChip`、`LiveBadge` | `toneColors()`（`status.*`、`brand.soft/onSoft`）、`radius.xs`、`typography.badge` | 语义色由 `tone.ts` 统一 |
| `StatusDot`（`HwStatusDot`） | `StatusDot` | `toneColors()`、`radius.pill` | 可选发光（glow） |
| `Chip` | `Chip`、`RangeChips` | `brand.primary`、`bg.surface`、`border.control`、`text.onBrand/muted`、`radius.pill` | 选中态使用品牌色 |
| `SegmentedControl`（`HwSegmentedControl`） | `SegmentedControl`、`MiniSegmented` | `bg.segmentedTrack`、`bg.surface`、`text.primary/muted`、`radius.md`、`elevation.card` | 选中段浮起 |
| `SearchPill`（`HwSearchPill`） | `SearchPill` | `bg.surface`、`text.primary/subtle`、`border.hairline`、`radius.pill`、`elevation.card` | 内嵌 `SearchIcon` |
| `FilterChipRail`（`HwFilterChipRail`） | `FilterChipRail`、`HorizontalPillTabs`、`HorizontalCategoryRail` | `Chip` 令牌 + `spacing['2']` | 横向滚动，基于 `Chip` |
| `Switch` | 设置项开关 | `brand.primary`、`bg.segmentedTrack`、`bg.surface` | 包装 RN `Switch` |
| `Checkbox` | `DangerConfirmDialog` 复选框、表单勾选 | `brand.primary`、`border.control`、`text.primary/onBrand`、`radius.xs` | `accessibilityRole="checkbox"` |

## 复合组件

| 组件 | 覆盖原型类型 | 核心绑定令牌 | 备注 |
| --- | --- | --- | --- |
| `RingGauge`（`HwRingGaugeCard` 的环形部分） | `RingGauge`、`ResourceOverviewCard` | `chart.track/cpu/memory/disk`、`status.warning/danger`、`text.primary/muted`、`typography.scale.metricLarge/metricLabel`、`layoutConfig.ringGaugeSize/ringStrokeWidth` | 阈值：`>=70` 警告、`>=90` 危险；中心显示取整百分比与「可用」，维度名在圆环下方 |
| `MiniProgressBar` | 资源行、指标条 | `chart.track`、`chart.cpu/memory/disk`、`status.warning/danger`、`radius.pill` | 填充宽度按百分比，上限 100% |
| `KeyValueCard` | `KeyValueCard`、`EnvVarCard`、只读信息卡 | `bg.surface`、`border.hairline`、`text.primary/muted`、`spacing['2']/['3']` | 值可指定等宽字体 |
| `LogStreamBox`（`HwCodeViewport`） | `LogStreamBox` | `bg.codeBlock`、`text.code`、`status.warning`、`bg.surface`、`radius.md`、`typography.code` | 深色底两模式一致；搜索高亮、行数切换、自动滚底、复制入口；文案由调用方传入 |
| `MonospaceCodeEditor`（`HwYamlEditor`） | `MonospaceCodeEditor`、Compose YAML 编辑 | `bg.codeBlock`、`text.code/muted`、`status.dangerBg/dangerText`、`radius.md`、`typography.code` | 行号列；`errorLine` 标记校验失败行 |
| `Skeleton`（`HwSkeleton`） | `Skeleton` | `skeleton.base/shimmer`、`radius.sm` | RN `Animated` 循环透明度 |
| `EmptyState`（`HwEmptyState`） | `EmptyStateCard` | `text.primary/muted`、`spacing['3']/['6']` | 可选主操作 |
| `ErrorState` | `ErrorBannerCard` | `status.danger`、`text.primary/muted`、`iconSize.empty` | 主/次操作，内嵌 `AlertIcon` |
| `Toast`（`HwToast`） | `Toast` | `bg.surface`、`border.hairline`、`text.primary`、`status.*`、`radius.md`、`zIndex.toast` | 顶部浮层，`visible=false` 不渲染 |
| `BottomSheet`（`HwBottomSheet`） | `BottomSheet` | `bg.surface`、`bg.overlay`、`border.control`、`radius.xl`、`zIndex.sheet` | 点遮罩关闭；底部安全区 |
| `DangerConfirmDialog`（`HwConfirmDialog`） | `DangerConfirmDialog`、`WarningConfirmDialog`、`CenterDialog` | `bg.surface`、`bg.overlay`、`status.danger/warning`、`radius.xl`、`zIndex.dialog`、`elevation.floating` | 复选框默认不勾选；点遮罩不关闭；确认中 Loading 且取消禁用 |
| `Banner`（`HwBanner`） | `InlineResultBanner`、`InfoNoticeBanner`、`ReadOnlyNoticeStrip`、`SecurityFootnote` | `brand.soft/onSoft`、`status.success/warning/dangerBg` 与对应 `*Text`、`radius.sm`、`typography.caption/bodyMedium` | `tone = info/success/warning/danger`；标题、正文、可选动作；`info` 使用品牌 soft 通知对 |
| `Timeline` | 证书签发状态机、任务执行时间线 | `status.success/danger`、`brand.primary/soft`、`border.hairline/control`、`bg.surface`、`radius.pill` | 状态 `done/active/error/pending`；pending 文案降级为 muted |
| `FormField` | 表单字段容器、内联错误 | `text.secondary/muted`、`status.dangerText`、`spacing['2']` | label + required 标记 + hint/error；error 优先于 hint |
| `SelectField` | 表单下拉、协议/证书/周期选择 | 与 `TextField` 相同的 surface/hairline/danger 绑定 + `BottomSheet` | 受控组件；禁用项不可选；选项由调用方传入 |
| `FeatureRow` / `FeatureTile` | 全部功能目录、快捷卡 | `bg.surfaceSoft`、`brand.soft`、`text.primary/secondary/muted`、`radius.sm`、`StatusChip` | 只接收展示数据与 `onPress`，不读 store、不路由 |

## 共享工具

| 模块 | 作用 |
| --- | --- |
| `tone.ts` | `Tone`/`LoadTone` → 语义色；RingGauge/MiniProgressBar 阈值（70/90） |
| `style.ts` | `shadowStyle()` 把令牌阴影转成 RN 属性；`textStyle()` 展开字阶 |
| `icons/SearchIcon`、`icons/AlertIcon` | 基于 `react-native-svg`，颜色/线宽来自令牌 |
| `src/core/logs/filter.ts` | 日志分行、Tail 窗口、关键词/状态码过滤、向上加载合并（纯函数） |
| `src/core/format/bytes.ts` | 清理大小 GB/MB 展示、预计/实际释放对照（纯函数） |
| `src/core/cron/next-runs.ts` | `/cronjobs/next` 时间展示与截取，不计算 cron（纯函数） |
| `src/core/errors/permission.ts` | 「无权限 / 不支持」分类与文案键，供传输层接包络 |
| `src/features/ai/components/ChatBubble.tsx` | AI 问答气泡：工具调用、来源脚注、截断标记、时间 |

## 约束

- 组件只通过 `useAppTheme()` 取颜色/字号/间距，不硬编码视觉值。
- 文案、占位符、操作标签全部由调用方经 `src/core/i18n` 传入，组件内无中文。
- 组件不读取业务 store；`DangerConfirmProvider` 只管理确认队列。
- 每个组件至少有 light/dark 渲染测试；阈值与确认行为有专项测试。
