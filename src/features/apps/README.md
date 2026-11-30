# apps · 应用商店与已安装应用（T10）

## 结构

```
api/
  apps.ts      商店/已安装/详情/安装/升级/操作请求
  parse.ts     面板载荷 → 客户端类型（含参数脱敏判定）
  tasks.ts     /logs/tasks/read → TaskReadResult
  taskId.ts    客户端生成 taskID（expo-crypto randomUUID）
  types.ts     CatalogApp / AppDetail / InstalledApp / AppOperation
taskStream.ts  3 秒轮询抽象（页面不直接 setInterval）
hooks/         商店、已安装、详情、升级版本、任务进度
components/    商店卡片、已安装卡片
screens/       Apps / AppDetail / AppInstall / TaskProgress / InstalledAppDetail
```

## 约束

- 分类只来自 `/apps/tags`，不写死分类名。
- 安装表单完全按 `detail.params.formFields` 动态渲染；必填/数字/`rule` 内联校验。
- 任务页只依赖 `TaskStream`：离开取消订阅，回来先读一次当前状态。
- 卸载两个复选框默认不勾选；未勾选字段不进入请求体。
- 已安装参数默认脱敏，逐个点「显示」才展示明文。
- 应用图标接口需鉴权头，列表暂用首字母色块（见 `.planning/T10-apps/findings.md`）。
