# more · 更多（T12）

## 结构

```
components/
  GroupedListCard   分组卡（图标 + 标题 + 副标题 + 尾值 + 可选跳转）
  RowGlyph          分组卡线条图标
screens/
  MoreScreen        Tab 5：当前面板、网站入口、外观/刷新设置、安全与关于
```

## 约束

- 模块入口只有「网站管理」（一期只读）；终端、文件、AI、生物识别等**不放入口**。
- 外观模式：跟随系统 / 浅色 / 深色，持久化到 `expo-sqlite/kv-store`，由
  `src/core/theme/store.ts` 的 `useThemeStore` 在 App 启动时 `hydrate()`。
- 概览刷新频率：3s / 5s（默认）/ 10s / 仅手动，持久化到
  `src/core/preferences/preferences.ts` 的 `usePollingStore`；概览与下钻的
  `refetchInterval` 统一读 `useOverviewPollMs()`，修改后立即作用于概览页。
- 「证书预警数」与「站点数」复用网站列表查询缓存，不额外发请求。
- 关于版本号来自 `expo-constants` 的 `expoConfig.version`。
