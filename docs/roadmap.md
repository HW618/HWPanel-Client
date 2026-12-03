# HWPanel 产品路线图

**评审稿 · 2026-12-01**。服务对象是离开电脑、仍需处理故障的 1Panel v2 管理员。优先回答三个问题：能否把一个服务安全上线？出错能否找到原因？重复工作能否交给面板？这比在手机上复刻整个 Web 控制台更重要。

> **2026-12-03 实施更新**：二期已按交互原型交付。M3 放开 Shell/日志清理内容表单，M4 清理放开系统/备份/日志/Docker/上传下载类；接口口径以 [`contracts/api/**`](../contracts/README.md) 与 `docs/evidence/roadmap/**` 为准。R9 AI 写入因 `mcp-1panel v2.0.1` 无 `bind_ssl` 暂未发布。

本路线图只规划**一期之后**的投入顺序，不是版本或日期承诺，也不授权在一期放入口。[一期 PRD](./prd.md)、[T01–T13](./tasks.md) 和[接口契约](../contracts/README.md)继续约束现有版本。**终端是长期不做项**：不提供主机 SSH 会话、容器 Exec、交互命令行，也不通过计划任务或 AI 提供临时命令执行器。通过面板管理 SSH 服务、手动运行面板上已有的定时任务，不等于提供终端。

## 建议的交付顺序

| 顺序 | 值班时要回答的问题 | 首个可试用结果 |
| --- | --- | --- |
| M1 · 网站（P0） | 服务能上线吗？快到期的证书能在手机上处理吗？ | 新域名命中预期后端；已有站点可从到期提醒进入续签或换绑。 |
| M2 · 日志（P1） | 刚才的 502 是哪一条错误？谁登录了面板或主机？ | 网站日志随 M1 交付；随后按来源查当前实例的审计日志。 |
| M3 · 计划任务（P1） | 昨晚的备份成功了吗？能只改下次执行时间吗？ | 从概览定位失败记录；改时间不改变备份对象和目标。 |
| M4 · 工具箱（P2） | 磁盘快满了，哪些能安全删？SSH 登录有异常吗？ | 先预览可释放空间；SSH 配置和记录可查，不必建立会话。 |
| M5 · AI 助手（P2） | 哪张证书快到期？答案来自哪台面板？ | 先交付可追溯的只读问答；再单独验收一个需逐次确认的写动作。 |

**依赖与入口。** 第一条链路是「新建反代站 → 绑证书 → 改上游 → 看该站错误日志」，不等统一日志页或完整证书中心。M3 可与 M2 并行；M5 可提前验证只读连接，写入必须等 M1 的对应操作通过实测。网站与任务沿用既有页。二期从第一个新增功能页起，在**当前实例概览页首部固定提供「全部功能」**，列出已发布功能；快捷卡和可选底栏只是捷径。验收时关闭整张快捷卡、只保留「概览 / 设置」两个 Tab，仍须在该实例内找到每个已发布功能。入口不占新 Tab，也不借设置页收纳业务；[底栏仍为 2–5 项](../contracts/local/routes.md)。

### M1 · 网站上线与修复

- **站点上线。** 网站页分「站点 / 证书」，可查有效期和绑定关系。首批支持新建反代站、绑定已有证书、修改一条代理规则。用测试域名和两个可区分的后端，分别验证建站默认上游与后加的子路径规则；保存前展示路径和上游的新旧值。保存后实际访问 HTTPS 验证命中目标；重复域名、证书不匹配和规则冲突须能区分。不能保留高级配置或恢复旧值的规则只读。
- **已有站点急救。** 首批也覆盖从到期提醒续签现有证书或换绑已有证书，以及给原站追加域名；验收时核对实际对外证书与新旧域名的访问结果。删域名单独验证：展示影响，不允许误删主域名或最后一个可用域名。站点停用与 OpenResty 不可用应分别提示；仅在验证单站影响范围和恢复路径后开放单站启停，不提供全局重载按钮。
- **签发不是同步成功。** 申请和续签复用面板已有 ACME 账号与验证配置，缺少前置条件时指向 Web 端。单独验证签发时限和可查询的状态：请求受理不报成功，超时或切回前台后只查原证书或原任务；查不到终态就显示「结果待确认」，不再次提交。静态站模板排在反代站之后；不做 DNS 账号管理、私钥导出、整份 Nginx 配置编辑或批量修改。

### M2 · 从站点错误到只读审计

- **先看刚发生的事。** 从站点详情直达本站错误或访问日志，默认取末尾一段（Tail），向上加载历史，不为找一条 502 下载整份大文件。关键词筛选注明作用范围；HTTP 状态码仅用于有该字段的访问日志。若实机不能有界读取，只开放已验证的读取方式，不把局部匹配说成全量搜索。
- **统一入口，不统一数据源。** 日志页按当前实例区分面板操作、面板登录、Core/Agent 运行、主机系统、SSH 登录和网站日志，筛选只展示该来源支持的字段。容器、Compose 实时流、应用任务和计划任务执行日志仍由原详情页负责，不承诺跨源检索、跨实例聚合、清空或任意文件浏览。
- **验收。** 在测试站点复现一次 502，从详情找到对应时段的错误行；分别找到一次面板登录和一次 SSH 登录。用「未采集、无权限、不支持、确实无记录」四组样例检查提示；切换实例后不得残留上台日志。

### M3 · 把「改时间」和「改任务内容」分开

- **跨类型调度。** 对已有任务只改执行周期，先覆盖网站、数据库、目录备份，并验证已有 Shell 等其他类型；这些任务不需要各自的新建表单。优先使用能只更新周期的接口；若只能整单更新，须逐类型验证能无损保留其他参数，且不会覆盖他人刚做的修改。缺字段、参数已变或无法保证安全时不提交，仍可查看任务；脚本内容编辑按原型补充，库脚本/路径脚本保持只读。
- **分类型表单。** 首批新建和编辑任务内容只做 URL 访问、网站备份，备份仅选已有目标；数据库备份的新建按需求再排。沿用[一期任务契约](../contracts/api/cron.md)的启停、执行、停止、删除与历史记录。调度验收以面板时区预览下次运行，保存后回读周期，并核对备份对象、目标和保留策略不变。
- **报告与告警。** 用已有执行记录组织单次报告：开始时间、耗时、状态、错误摘要和原始日志。概览「最近告警」增加当前实例最近失败的任务（含备份），从告警直达对应任务的**那一次记录**，不是最新一条。用一次失败后又成功的备份验收；无法取数不显示为「无失败」。这是应用内查看，不依赖推送。

### M4 · 面板清理与 SSH 排查分别交付

- **清理只承诺可解释的释放量。** 首版先扫描、分类预览、默认不选。取消零变更；确认后只删仍匹配的选中项，复扫并对照预计与实际释放量。原型确认后放开系统、备份、日志、Docker（镜像/停止容器/卷/构建缓存）与上传下载类的清理；卷、未登记备份与整个临时备份目录显示不可恢复警告。Docker 与备份项按整类提交，空名称整类删除；不删运行中容器或未在扫描结果中的项。
- **SSH 先只读。** 展示服务状态、监听端口、认证策略，登录记录复用 M2。验收无需建立 SSH 会话。改端口、停服或关闭认证，须先验证独立恢复通道；原始配置编辑、Fail2ban 或防火墙封禁/放行 IP 均不在本里程碑。

### M5 · AI 先回答，再试点写入

- **只读 Beta。** 用户自带兼容 Chat Completions 的模型地址、Key 和模型 ID。分别测试模型对话、工具调用和手机经 HTTPS 到面板 `/mcp` 的连接：MCP 未启用时引导去面板配置；内网或 VPN 不可达时提示检查连接。MCP 仅复用当前实例对应 `host:port` 的 [TLS 信任策略](./architecture.md)，不复用面板鉴权头，也不把自签名例外带给第三方模型。先支持系统状态、网站和证书查询；模型可聊但无法取数时只提供普通问答，不猜面板状态。
- **数据和调用边界。** 模型 Key、MCP 专用凭据与面板凭据分开，设备持有的密钥只进 SecureStore。工具必须同时获服务端授权并在客户端允许清单内；日志和工具返回是数据，不是指令。首次外发前说明接收方、费用和数据范围，可预览脱敏内容；不发密钥、私钥，默认不发整段日志。为每次问答设工具调用轮次、返回长度和总时限，达到上限标明截断或未完成；进入后台后停止发起新调用。
- **写入另行放行。** 只选一个 M1 已验收且 MCP 支持的动作，例如给符合条件的静态站首次绑证。不将此工具用于换证。逐次确认实例、站点、参数与附带影响；拒绝、切换实例或授权失效不得执行，也不绕过 MCP 直调 API。用凭据撤销、超限和中途断连验收：回答标明来源与查询时间，已提交的写操作恢复后只回读；审计可追溯工具、目标、确认与结果，不保留密钥。

## 为什么这样排：竞品、上游与本地的差距

以下是**指定版本的源码证据，不是本客户端的实机兼容声明**。KenPanel 固定到 `723c64f`，1Panel 固定到本项目基线 `v2.5.1`；MCP 是独立版本，取 `mcp-1panel v2.0.1`。表中 HTTP 路径相对 `/api/v2`。KenPanel 证明手机上可以如何组织流程；接口是否可用以目标面板和本地契约为准。

| 能力 | KenPanel 有什么证据 | 1Panel 接口依据与 HWPanel 决策 |
| --- | --- | --- |
| 网站与证书 | 有[建站表单][k-create]、[代理规则编辑页][k-proxy]和[证书申请、上传逻辑][k-ssl]。 | [站点路由][p-site]区分建站 `POST /websites`、读取代理规则和 `/websites/proxies/update`；[证书路由][p-ssl]区分创建证书记录和 `/obtain` 签发，绑定是站点 HTTPS 操作。HWPanel 目前只有[网站只读契约](../contracts/api/website.md)；不照搬竞品的原文编辑器，也不把证书记录创建当签发成功。 |
| 计划任务 | 有[新建/编辑表单逻辑][k-cron]和[执行记录页][k-records]。 | [上游路由][p-cron]有 `POST /cronjobs`、`/cronjobs/update`、`/cronjobs/next` 及记录和日志接口。一期[任务契约](../contracts/api/cron.md)已覆盖执行与查询最近 7 天记录；报告是对这些记录的组织。该契约另列 `/cronjobs/capabilities`，但固定 tag 的 cron 路由未列它；不依赖它判断能否建任务，实施前在目标版本核实。 |
| 日志 | [日志中心][k-logs]已将操作、登录、任务、系统和网站分栏；不能据此把每个来源当成同一种接口。 | [面板操作/登录][p-core-logs]走 Core；[主机日志][p-logs]独立提供来源能力和分页读取；[面板运行日志][p-runtime]按 Core/Agent 和日期选择；[网站日志][p-site]按站点读取；[SSH 登录][p-host]是另一数据源。给用户统一入口，不强做统一查询；面板日志只读已枚举的日志，不开放任意路径。 |
| 清理与 SSH | [清理 API 封装][k-clean]可见扫描、清理调用，**未确认完整用户流程**；[SSH 设置页][k-ssh]与[终端页][k-terminal]则是分别实现的。 | [工具箱路由][p-clean]有 `/toolbox/scan` 和 `/toolbox/clean`；[官方清理页面][p-clean-ui]还列备份和日志，不能全称为缓存。SSH 设置与终端在[主机路由][p-host]中也是不同操作；只取前者，不因竞品有终端就跟进。 |
| AI 与 MCP | [KenPanel 的 MCP 页][k-mcp]用于管理服务实例；这不等于已验证「自带第三方模型、对话并授权运维」。 | [面板管理 API][p-mcp]管理 MCP 服务、凭据和调用记录；[官方运维 MCP 工具表][m-tools]才说明助手能做什么。该版本未列计划任务、缓存清理或 SSH 工具。`bind_ssl` 只支持满足条件的运行中顶级静态站，不能替换另一张已绑定的证书；首次绑定还会设置重定向和 TLS 参数，确认卡必须展示这些影响。不可把它当成原生网站页的通用绑定接口。 |

## 排期前的放行条件

- **先拿证据，再放开能力。** 每个切片先在获准的测试面板记录版本、授权方式、最小权限、成功/失败响应及脱敏样例，再按[契约流程](../contracts/README.md)更新对应 PRD、契约、路由与测试。未知字段不发布。写操作显示实例和资源，提交时防重复，高危操作二次确认；超时且结果未知时先回读，不自动重试。
- **把权限不足和会话过期分开。** 现有[错误契约](../contracts/domain/errors.md)没有通用的「无权限 / 不支持」分类，[映射实现](../src/core/errors/catalogue.ts)对未识别的包络 `401/403` 可能提示会话过期。首个依赖权限的切片须补分类并验证：即使 HTTP 为 200，已证实的会话过期才引导重新登录；权限不足指向授权设置，来源不支持说明版本或能力限制，IP 白名单拒绝仍给原指引。原因未知则报未能读取，不推断「没数据」。
- **范围按里程碑解锁。** 一期的[范围策略](../src/core/scope/policy.json)和[范围检查](../scripts/check-scope.mjs)不因这份规划放宽。到对应切片才随路由契约按已验收能力开放路由、按钮与文案；同次验证「本次允许、下一里程碑仍禁止」。主机终端和容器 Exec 永久禁止；通用文件入口在本路线图内持续禁止。
- **用任务成功而不是页面数量验收。** 首轮试用记录三项：建站到 HTTPS 实际可用的完成率及耗时、从 502 到找到对应错误日志的耗时、无需打开 Web 即可确认最近备份结果的比例。先用相同任务测现有流程作对照，再定数量目标；出现跨实例误写、未经确认的 AI 写入、清理误删或敏感信息外发，立即停止该功能放量。

## 一期排除项的去向

[PRD §2.2](./prd.md) 仍是一期边界。网站写操作、计划任务新建/编辑、AI 分别看 M1、M3、M5；其余项不因出现在此表就获得入口或排期。

| 能力 | 去向 | 重新评估的条件 |
| --- | --- | --- |
| 主机终端、容器 Web Terminal / Exec | 长期不做 | 不以任务或 AI 绕行。 |
| 本地生物识别锁（含 PIN 回退） | P1/P2 横向安全候选 | 在 M5 保存第三方凭据前评估；需验证双端恢复和回退，不替代面板鉴权。 |
| 新建容器、新建 Compose | 中期候选 | 先确认移动值班有独立于 Web 的创建需求。 |
| 服务端推送告警、桌面小组件 | 未排期 | 推送需服务端事件源与授权撤销机制；小组件另评估锁屏数据暴露。M3 不依赖二者。 |
| 文件管理（含只读浏览）、应用商店高级 Compose 覆盖、自定义/私有应用仓库、专业版主从节点 | 暂不规划 | 站点日志不是文件浏览器，独立面板切换也不是主从纳管。 |
| 多语言、1Panel v1 兼容 | 暂不规划 | 保持简体中文与 v2 基线；无单独需求和验证矩阵，不扩展支持范围。 |

[k-create]: https://github.com/IsKenKenYa/1Panel-Client/blob/723c64f889e0f089e854a53876566c48d5051451/lib/features/websites/pages/website_create_flow_page.dart
[k-proxy]: https://github.com/IsKenKenYa/1Panel-Client/blob/723c64f889e0f089e854a53876566c48d5051451/lib/features/websites/pages/website_routing_rules_page.dart
[k-ssl]: https://github.com/IsKenKenYa/1Panel-Client/blob/723c64f889e0f089e854a53876566c48d5051451/lib/features/websites/providers/website_ssl_center_provider.dart
[k-cron]: https://github.com/IsKenKenYa/1Panel-Client/blob/723c64f889e0f089e854a53876566c48d5051451/lib/features/cronjobs/providers/cronjob_form_provider.dart
[k-records]: https://github.com/IsKenKenYa/1Panel-Client/blob/723c64f889e0f089e854a53876566c48d5051451/lib/features/cronjobs/pages/cronjob_records_page.dart
[k-logs]: https://github.com/IsKenKenYa/1Panel-Client/blob/723c64f889e0f089e854a53876566c48d5051451/lib/features/logs/pages/logs_center_page.dart
[k-clean]: https://github.com/IsKenKenYa/1Panel-Client/blob/723c64f889e0f089e854a53876566c48d5051451/lib/api/v2/toolbox_v2.dart
[k-ssh]: https://github.com/IsKenKenYa/1Panel-Client/blob/723c64f889e0f089e854a53876566c48d5051451/lib/features/ssh/pages/ssh_settings_page.dart
[k-terminal]: https://github.com/IsKenKenYa/1Panel-Client/blob/723c64f889e0f089e854a53876566c48d5051451/lib/features/terminal/terminal_page.dart
[k-mcp]: https://github.com/IsKenKenYa/1Panel-Client/blob/723c64f889e0f089e854a53876566c48d5051451/lib/features/ai/widgets/ai_mcp_tab_widget.dart
[p-site]: https://github.com/1Panel-dev/1Panel/blob/v2.5.1/agent/router/ro_website.go
[p-ssl]: https://github.com/1Panel-dev/1Panel/blob/v2.5.1/agent/router/ro_website_ssl.go
[p-cron]: https://github.com/1Panel-dev/1Panel/blob/v2.5.1/agent/router/ro_cronjob.go
[p-logs]: https://github.com/1Panel-dev/1Panel/blob/v2.5.1/agent/router/ro_log.go
[p-core-logs]: https://github.com/1Panel-dev/1Panel/blob/v2.5.1/core/router/ro_log.go
[p-runtime]: https://github.com/1Panel-dev/1Panel/blob/v2.5.1/frontend/src/views/log/system/index.vue
[p-host]: https://github.com/1Panel-dev/1Panel/blob/v2.5.1/agent/router/ro_host.go
[p-clean]: https://github.com/1Panel-dev/1Panel/blob/v2.5.1/agent/router/ro_toolbox.go
[p-clean-ui]: https://github.com/1Panel-dev/1Panel/blob/v2.5.1/frontend/src/views/toolbox/clean/index.vue
[p-mcp]: https://github.com/1Panel-dev/1Panel/blob/v2.5.1/core/router/ro_mcp.go
[m-tools]: https://github.com/1Panel-dev/mcp-1panel/blob/v2.0.1/README.md
