# cron · 计划任务（T11）

## 结构

```
api/
  cron.ts      列表/启停/执行/停止/删除/执行记录/日志/下次执行
  parse.ts     面板载荷 → CronTask / CronRecord
  types.ts
labels.ts      type 文案映射、耗时格式化、周期描述
hooks/         任务列表（5 秒轮询）、执行记录（运行中 3 秒轮询）、单条日志、下次执行
components/    CronTaskCard
screens/       Tasks（可选任务功能页）、TaskDetail（执行历史与日志）
```

## 约束

- 一期只读 + 启停/执行/停止/删除；**不提供新建与编辑**。
- 「运行中」由 `lastRecordStatus ∈ {Waiting, Running}` 推导，任务自身状态只有
  `Enable/Disable/Pending`。
- 启停开关乐观更新，失败后重新拉取回滚，并 Toast。
- 停止使用**执行记录 ID**；删除必须经 `useDangerConfirm()`。
- 周期描述由 `src/core/cron/humanize.ts` 生成，无法解析时回退原始表达式。
- 执行记录时间窗固定最近 7 天（面板接口必填），且在每次请求/刷新时实时生成。
