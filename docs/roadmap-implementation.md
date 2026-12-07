# HWPanel 二期实施计划（M1–M5）

- **版本**：v1.0 · 2026-12-01
- **输入**：[路线图](./roadmap.md)、[二期原型规格](./design/roadmap-prototype.md)、[接口契约](../contracts/README.md)
- **状态**：R0–R10 已实施；除 R9 外均已发布。R9 因 `mcp-1panel v2.0.1` 无 `bind_ssl` 保持禁用（复核记录见 [R9 追踪](./evidence/roadmap/R9/bind-ssl-tracking.md)）。
- **原则**：先取证、再改契约、再写代码；一个切片一个 `feat/<Txx-slug>` PR。

---

## 1. 当前基线

| 项 | 状态 |
| --- | --- |
| 一期 T01–T13 | 已完成并合入 |
| 二期交互原型 | `docs/design/preview-roadmap.html`（26 屏，M1–M5 + 入口） |
| 二期页面/字段/状态规格 | `docs/design/roadmap-prototype.md` |
| 新增端点 | R2–R8、R10 已取证并回填契约；R9 未发布 |
| 路由白名单 | 已按 `publishedSlices` 放开 R2–R8、R10 |
| 范围策略 | 同上；本切片允许、其他里程碑仍禁止的用例保留 |
| 错误分类 | R1 已补「无权限 / 不支持」 |

---

## 2. 放行门禁（Evidence Gate）

任何切片进入实现前，必须先在**获准的测试面板**记录以下证据，并回填 `contracts/**`。

### 2.1 每条端点证据的最小内容

| 项 | 要求 |
| --- | --- |
| 环境 | 面板版本（固定 `v2.5.1` 或明确版本）、OS、是否容器化 |
| 授权 | 鉴权方式（API-Key / 用户名密码）、账号角色、最小权限 |
| 请求 | 方法、路径（相对 `/api/v2`）、完整请求体、必要头 |
| 成功响应 | HTTP 状态、包络 `code/message/data`、字段类型、分页/时间窗 |
| 失败响应 | 至少覆盖 401、403/权限、404、参数错误、冲突、超时 |
| 副作用 | 写操作的前后读回、影响范围、是否可恢复旧值 |
| 并发 | 他人同时修改时的版本/冲突表现 |
| 脱敏 | 删除 Key、Token、密码、私钥、完整日志；保留字段形状 |

### 2.2 各里程碑必须取得的证据

| 里程碑 | 必需证据 | 主要未决 |
| --- | --- | --- |
| M1 | 建站、代理规则读写、证书申请/续签/绑定、域名增删、单站启停、OpenResty 异常 | 请求体、字段、重定向/TLS 参数、并发旧值 |
| M2 | 面板操作/登录、Core/Agent、主机、SSH、网站错误/访问日志 | 端点、时间窗、分页/有界读取、权限错误包络 |
| M3 | 任务详情/版本、只更新周期、创建 URL/网站备份、记录/日志、`/next` | 是否有专用周期端点、整单更新的字段保留 |
| M4 | 扫描/清理、复扫、跳过文件、SSH 状态/认证/登录 | 响应字段、权限、超时、恢复能力 |
| M5 | MCP 启用/鉴权/工具表、模型兼容性、`bind_ssl` 前置条件、审计 | 工具参数、TLS、写入回读、撤销 |

> 证据建议存放：`docs/evidence/roadmap/<slice>/<endpoint>.md`（脱敏后），PR 描述引用文件名。

---

## 3. 实施切片

> 编号 `R*` 仅为二期内部编号；正式任务编号以 `docs/tasks.md` 或新任务表为准。

| ID | 里程碑 | 交付 | 主要代码落点 | 前置 | 验收要点 |
| --- | --- | --- | --- | --- | --- |
| **R0** | 基础 | 设计系统增量：`Banner`、`Timeline`、`ChatBubble`、`FeatureRow/Tile`、表单字段组合；纯函数与测试 | `src/core/ui`、`src/core/format`、`src/core/cron` | 无 | light/dark 渲染测试；无业务 store；无硬编码值 |
| **R1** | 基础 | 错误分类补「无权限/不支持」；路由与范围策略按切片灰度 | `contracts/domain/errors.md`、`src/core/errors`、`contracts/local/routes.md`、`src/core/scope/policy.json`、`scripts/check-scope.mjs` | 端点取证 + 权限样例 | 403 不误报会话过期；本切片允许、其他里程碑仍禁止 |
| **R2** | M1 | 新建反代站（表单/校验/差异/提交/回读）+ 单条代理规则修改 | `src/features/websites/**` | R1、建站/规则取证 | 默认上游与子路径分别命中；冲突/不匹配分别提示 |
| **R3** | M1 | 证书绑定/续签状态机、域名管理、单站启停 | `src/features/websites/**`、`src/features/certificates/**`（或 websites 子域） | R1、证书/域名/启停取证 | 受理不报成功；查不到终态显示待确认；主域名/最后域名保护 |
| **R4** | M2 | 日志中心 + 站点日志 + 四类受限状态 | `src/features/logs/**`、`src/core/logs` | R1、日志取证 | Tail/向上加载；状态码仅访问日志；四态可区分；实例隔离 |
| **R5** | M3 | 只改周期 + URL/网站备份内容表单 + 单次报告 + 告警直达 | `src/features/cron/**`、`src/features/tasks/**` | R1、cron 取证 | 目录/数据库/网站/Shell 周期可改；其他参数不变；报告定位那一次 |
| **R6** | M4 | 清理扫描/预览/确认/复扫 | `src/features/toolbox/**` | R1、toolbox 取证 | 默认不选；取消零变更；预计/实际对照；范围外不删 |
| **R7** | M4 | SSH 只读状态 + 登录记录复用 | `src/features/toolbox/ssh/**` | R1、host 取证 | 无会话；改端口/停服禁用并说明恢复通道 |
| **R8** | M5 | AI 只读：模型/MCP 配置、首次外发、工具调用、来源/时间 | `src/features/ai/**` | R1、MCP/模型取证 | 未启用可普通问答；不可达提示；轮次/长度/时限 |
| **R9** | M5 | AI 写入试点（首次绑证）+ 审计 | `src/features/ai/**` | R8、R3、`bind_ssl` 实测 | 逐次确认；拒绝/切实例/授权失效不执行；回读与审计 |
| **R10** | 入口 | 全部功能目录 + 底栏/快捷卡验收模式 + 范围回归 | `src/core/navigation/feature-catalog`、`src/features/settings`、`app/**` | 各功能已发布 | 关闭快捷卡 + 仅概览/设置仍可达；底栏 2–5；入口不占 Tab |

### 3.1 推荐顺序

```
R0 → R1 → R2 → R3 → R4 → R5 → R6 → R7 → R8 → R9 → R10
```

- R4、R5、R6、R7 可在 R2/R3 之后并行，但每个都必须先完成自己的取证与 R1 灰度。
- R10 最后做，避免把未发布功能列进入口。

---

## 4. 可先做的无接口工作（R0）

这些不依赖新端点，可立即作为独立 PR：

1. **通用横幅 `Banner`**：`tone: info | success | warning | danger`、标题/正文/动作；令牌绑定。
2. **时间线 `Timeline`**：状态 done/active/error/pending；用于证书签发、任务执行。
3. **`ChatBubble`**：用户/助手、工具调用条、来源脚注、截断标记；放在 `src/features/ai/components`。
4. **`FeatureRow` / `FeatureTile`**：入口目录与快捷卡；只接收数据，不读 store。
5. **表单字段组合**：`FormField`（label/hint/error）+ `TextField` + `SelectField`（受控）；统一错误态。
6. **纯函数**：
   - `src/core/logs/filter.ts`：关键词、状态码、Tail 切片；有单测。
   - `src/core/format/bytes.ts`：GB/MB 展示与预计/实际对照。
   - `src/core/cron/next-runs.ts`：只做展示格式化，不计算 cron。
   - `src/core/errors/permission.ts`：先定义类型与文案，等 R1 接包络。
7. **组件映射表更新**：把二期新增组件补进 `docs/ui-components.md`。

**R0 完成标准**：light/dark 渲染测试、纯函数单测、无业务依赖、`npm run typecheck/lint/test` 全绿。

---

## 5. 代码约定（每个切片）

- 页面不直连 transport；只经 `src/features/*/api`。
- 查询用现有 query hooks；写操作用 mutation + Loading 防抖；失败回滚/回读。
- 高危操作走 `useDangerConfirm()`；复选框默认不勾选；确认中禁用取消。
- 所有文案走 `src/core/i18n`；不硬编码中文；不硬编码视觉值。
- 凭据只进 SecureStore；日志/审计/上报前 `redact()`。
- 切换实例清理 query cache 与本地日志状态；不得跨实例复用。
- 未知/未取证字段不进入已发布逻辑；需要时放 `TODO(verify)` 分支并默认关闭。

---

## 6. 测试矩阵

| 层 | 必测 |
| --- | --- |
| 单测 | 校验/冲突/状态机/纯函数/错误映射；边界 0、30、90 天；空/满/超长 |
| 组件 | light/dark；Loading/Empty/Error/Submitting；最长中文；动态字号 120% |
| 集成 | transport 包络、401/403、超时、TLS、版本；实例切换 |
| 导航 | 每个入口可达；返回不跨 Tab；关闭快捷卡/仅两 Tab 仍可达 |
| 写操作 | 重复点击、超时回读、并发修改、拒绝/撤销 |
| 范围 | `scripts/check-scope.mjs`；本切片允许、其他里程碑仍禁止 |
| 真机 | iOS/Android 各一次；自签名、明文 HTTP、后台/前台 |

---

## 7. PR 检查清单

- [ ] `Refs: Rxx` / 对应 `AC-xx`
- [ ] 契约变更说明（新增/修改的端点、字段标记）
- [ ] 证据文件链接（脱敏）
- [ ] 路由/范围策略变更与回归
- [ ] 空/错/加载/提交态截图或说明
- [ ] light/dark 双端
- [ ] Loading 防抖与高危确认
- [ ] 实例隔离与 `redact()`
- [ ] 文档同步（spec/tasks/README 按需）
- [ ] 不提交签名文件、`.env*`、凭据

---

## 8. 风险与待决

| 风险/决策 | 影响 | 处理 |
| --- | --- | --- |
| 无测试面板/权限 | 无法取证，不能进入 R2+ | owner 提供只读 + 最小写权限账号 |
| 写端点只能整单更新 | 可能覆盖他人修改 | 逐类型验证字段保留；否则只读周期 |
| 日志端点无有界读取 | 大文件风险 | 只开放已验证读取方式，不做全量搜索 |
| `bind_ssl` 前置条件 | AI 写入可能误操作 | 仅运行中顶级静态站、首次绑定、逐次确认 |
| 权限错误包络 | 403 误报会话过期 | R1 优先补分类 |
| 范围策略过早放宽 | 一期验收回退 | 按切片灰度 + 回归用例 |

---

## 9. 立即行动

1. **确认测试面板**：版本、地址、账号角色、可写范围、是否允许自签名/明文 HTTP。
2. **批准 R0**：先做无接口的设计系统与纯函数，保持可独立评审。
3. **采集 M1 证据**：建站、代理规则、证书、域名、启停各一条成功 + 一条失败样例。
4. **R1 落地**：补权限分类与路由/策略灰度。
5. **R2 开始**：建站 + 一条代理规则，先只开放到测试实例。

> 在 1–3 完成前，不应对 M1–M5 的写操作或新路由做“先写 UI 再补接口”的实现。
