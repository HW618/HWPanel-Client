# core/format

数值的人类可读格式化，双端共用（`contracts/domain/thresholds.md` §4）：

- `formatPercent`：整数 + `%`，用于展示；阈值判定仍用原始值。
- `formatBytes` / `formatRate`：B/KB/MB/GB/TB，1 位小数；`0` 不显示小数。
- `formatLoad`：1/5/15 分钟负载，2 位小数。
- `uptimeParts`：秒 → 天/时/分，文案由 `core/i18n` 组装。

单位保持 ASCII；任何中文文案不得出现在这里。
