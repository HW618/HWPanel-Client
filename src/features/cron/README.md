# cron · 计划任务（T11 / R5）

## 结构

```
api/
  cron.ts      列表/详情/启停/执行/停止/删除/创建/整单更新/执行记录/日志/下次执行
  backups.ts   已存在的备份目标（只读）
  parse.ts     面板载荷 → CronTask / CronTaskDetail / CronRecord / 备份目标
  types.ts
labels.ts      type 文案映射、耗时格式化、周期描述
schedule.ts    周期解析/生成、整单更新守卫、URL/网站备份内容构造
hooks/         任务列表、执行记录、单条日志、下次执行、最近失败
components/    CronTaskCard、ScheduleEditor、CronContentCard
screens/       Tasks、TaskDetail、TaskSchedule、TaskForm、TaskRecord
```

## 约束

- 面板**没有只改周期的端点**：`/cronjobs/update` 是整单更新，必须回传 `load/info` 的完整
  对象（含未知字段）。提交前重新读取并比对快照，提交后再次读回核对，任何非预期字段变化
  都禁止/报错。
- 只改周期覆盖 Shell、网站备份、数据库备份、目录备份；缺少类型必需字段时禁止提交。
- 内容表单只支持 URL 访问与网站备份；URL 面板没有 method 字段，固定 GET；网站备份只能
  选择已存在的备份目标，不新建存储、不读取远程凭据。
- 数据库备份不开放新建/内容编辑，只能改周期。
- 创建接口不返回 id，创建后重新搜索列表并回读定位。
- 「运行中」由 `lastRecordStatus ∈ {Waiting, Running}` 推导，任务自身状态只有
  `Enable/Disable/Pending`。
- 启停开关乐观更新，失败后重新拉取回滚，并 Toast。
- 停止使用**执行记录 ID**；删除必须经 `useDangerConfirm()`。
- 执行记录时间窗固定最近 7 天（面板接口必填），每次请求/刷新时实时生成；失败入口按
  `lastRecordTime` 定位那一条记录，取不到时退回任务详情，不显示「无失败」。
- 周期描述由 `src/core/cron/humanize.ts` 生成，无法解析时回退原始表达式。
- 报告页空日志显示「没有输出」，与日志加载失败区分。
