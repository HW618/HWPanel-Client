# 发现与决策

## 需求

- 概览资源卡下默认显示网站、日志、任务、工具箱四个快捷入口，并放大图标和底部导航。
- “全部功能”为平面可搜索目录，不再显示 M1/M2 等里程碑分组。
- 计划任务对齐 1Panel v2.5.1，包含 13 种类型、指定用户、自定义脚本、重试次数和报警。
- 工具箱恢复并提供明确选择的磁盘清理、SSH 启停、Fail2ban 黑白名单。
- SSH 登录失败记录可一键加入 Fail2ban 黑名单。
- AI 页提供 `1panel-mcp` 配置，使用当前实例 URL 与 API Key 自动填充，默认遮罩密钥。

## 研究发现

- 计划任务端点：`POST /cronjobs`、`POST /cronjobs/load/info`、`POST /cronjobs/update`。
- 主机用户：`GET /toolbox/device/users`；容器用户需按官方容器用户接口读取。
- SSH：`POST /hosts/ssh/search`、`POST /hosts/ssh/operate`、`POST /hosts/ssh/log`。
- Fail2ban：`GET /toolbox/fail2ban/base`、`POST /toolbox/fail2ban/search`、`POST /toolbox/fail2ban/operate/sshd`。
- 清理：`POST /toolbox/scan`、`POST /toolbox/clean`；分类为 system、backup、container、upload、download、systemLog。
- 官方 `mcp-1panel` stdio env：`PANEL_HOST`、`PANEL_ACCESS_TOKEN`；服务名使用 `mcp-1panel`。
- 计划任务对象选项：`POST /websites/options`、`GET /apps/installed/list`、
  `GET /databases/db/item/{type}`；官方支持多个 ID 以逗号连接及 `all`。
- 清理树的可删除节点可能位于父节点，UI 需要级联选择；提交仍需二次确认并重新扫描。

## 技术决策

| 决策                                        | 理由                                       |
| ------------------------------------------- | ------------------------------------------ |
| 新增独立 `logs`、`toolbox`、`ai` 可选功能页 | 保持功能域独立，可同时作为底栏或快捷入口   |
| 用 API 层纯函数解析面板响应                 | 页面不直连 transport，边界错误可控         |
| 清理按扫描树叶子选择并提交 `id` 集合        | 与官方接口能力一致，避免按 UI 文案猜测路径 |
| 密钥只在组件内存短暂出现并默认隐藏          | 符合凭据安全约束                           |
| 计划任务对象使用官方选项而非手填 ID         | 避免用户猜测内部标识，并与官方页面一致     |
| 清理父节点级联选中子树                      | 与官方 el-tree 行为及递归提交规则一致      |

## 遇到的问题

| 问题                               | 解决方案                                                         |
| ---------------------------------- | ---------------------------------------------------------------- |
| 旧范围禁止任务创建、工具和 AI      | 以最新用户需求为准同步扩展                                       |
| 官方页面部分报警通道受版本授权影响 | 默认展示邮件、Bark、自定义 Webhook，其他通道仅在服务端返回时使用 |

## 资源

- OpenDesign 主原型：`/Users/user/Documents/openlist-client/design/opendesign/hwpanel-mvp/index.html`
- 官方任务页：https://github.com/1Panel-dev/1Panel/blob/v2.5.1/frontend/src/views/cronjob/cronjob/operate/index.vue
- 官方任务 DTO：https://github.com/1Panel-dev/1Panel/blob/v2.5.1/agent/app/dto/cronjob.go
- 官方 toolbox API：https://github.com/1Panel-dev/1Panel/blob/v2.5.1/frontend/src/api/modules/toolbox.ts
- 官方 SSH API：https://github.com/1Panel-dev/1Panel/blob/v2.5.1/agent/app/api/v2/ssh.go
- 官方 mcp-1panel：https://github.com/1Panel-dev/mcp-1panel
