# 契约 · Fail2ban（SSH 黑/白名单）

服务：`/api/v2/toolbox/fail2ban`（`agent/router/ro_toolbox.go`、`agent/app/api/v2/fail2ban.go`）

## 变更

- 2026-12-02 / R7 / 初版：在 v2.5.1 真实面板（Ubuntu 24.04、fail2ban 1.0.2）实测
  `base`、`search`、`operate`、`operate/sshd`；成功与失败响应均已记录
- 2026-12-07 / R7 / 补批量封禁规则：提交前重读黑/白名单，提交 `现有黑名单 ∪ 新 IP`；
  读名单失败时禁止提交。单条添加/移出复用同一「先重读、后整表写入」路径。

## 1. 端点

| 标记 | 方法 | 路径 | 用途 |
|---|---|---|---|
| ✅ | GET | `/toolbox/fail2ban/base` | 服务状态与 sshd jail 摘要 |
| ✅ | POST | `/toolbox/fail2ban/search` | 读取一份名单；空名单返回 `data: null` |
| ✅ | POST | `/toolbox/fail2ban/operate` | 启动/停止/重启/开机自启 |
| ✅ | POST | `/toolbox/fail2ban/operate/sshd` | **整表替换**黑名单或白名单 |

**不调用**：`/toolbox/fail2ban/update`（逐项改配置）、`/toolbox/fail2ban/update/byconf`
（整份 jail 文件）、`/toolbox/fail2ban/load/conf`。本客户端只做名单与服务启停。

### 1.1 `GET /toolbox/fail2ban/base`

```
→ data: {
  isEnable: boolean;   // 开机自启
  isActive: boolean;   // 服务运行中
  isExist: boolean;    // fail2ban.service 是否存在
  version: string;     // 未运行时为 "-"
  port: number;        // sshd jail 监听端口
  maxRetry: number;
  banTime: string;     // 面板原样返回，如 "600"
  findTime: string;
  banAction: string;
  logPath: string;
}
```

实测：安装并运行 fail2ban 后 `isExist=true, isActive=true, version="1.0.2"`；
`systemctl stop fail2ban` 后 `isActive=false, version="-"`。未安装时四项状态为 false、
其余字段为服务端默认值，**不得**当作实际配置展示。

### 1.2 `POST /toolbox/fail2ban/search`

```jsonc
{ "status": "banned" }   // 或 "ignore"
→ data: string[] | null
```

实测：空黑名单返回 `data: null`；加入 `203.0.113.9` 后返回 `["203.0.113.9"]`。
白名单可能返回 CIDR（实测 `127.0.0.0/8`），客户端必须原样保留。
`status` 只接受 `banned` / `ignore`，其他值返回 `code: 400`。

### 1.3 `POST /toolbox/fail2ban/operate/sshd`

```jsonc
{ "ips": ["203.0.113.9"], "operate": "banned" }   // 或 "ignore"
→ data: null
```

- `operate: "banned"`：上游先 `fail2ban-client unban --all`，再封禁 `ips` 中的地址。
  因此这是**整表替换**；传空数组等于清空黑名单。
- `operate: "ignore"`：把 `ignoreip` 重写为 `ips.join(",")`，同样是整表替换。
- 客户端每次都必须提交完整名单，不能只提交新增/删除的单个地址。
- 单条添加/移出与批量封禁一样，先读取当前黑名单与白名单，再基于最新名单提交
  完整列表；批量封禁提交 `现有黑名单 ∪ 新 IP`，白名单命中的地址跳过。任一读取失败
  则不得提交，避免整表替换清空现有封禁或覆盖他人的并发修改。
- 提交后必须重新 `search` 回读；回读不一致时提示刷新，不显示「已保存」。
- 新增地址在客户端校验为单个 IPv4/IPv6；已有 CIDR 条目原样回传，不做规范化。

### 1.4 `POST /toolbox/fail2ban/operate`

```jsonc
{ "operation": "start" }   // start | stop | restart | enable | disable
→ data: null
```

实测 `stop` → `base.isActive=false`；`start` → `isActive=true` 且版本恢复。
停止服务后 `search` 会失败（`fail2ban-client` 不可用），客户端必须先读 `base` 再决定是否请求名单。

## 2. 展示与写入规则

1. `isExist === false`：只展示「未安装」与安装指引，不请求名单、不显示服务操作。
2. `isActive === false`：展示「未运行」与「启动服务」；不请求名单。
3. 黑/白名单分段展示，计数来自各自 `search` 的返回长度；空名单展示具体空态。
4. 添加/移出均为高危写操作：经 `useDangerConfirm()`；提交中按钮 Loading，禁止重复提交。
5. 同一地址不能同时存在于两份名单；客户端先拦截并提示「请先从另一份名单移出」。
6. 切换实例后重新读取 `base` 与两份名单，不保留上一实例数据。
7. 最近 SSH 登录复用日志中心 `ssh-login`，不在本页新建查询。
8. 不提供终端、命令执行、任意文件浏览；不读取私钥或面板凭据。

## 3. 错误

- 未登录/凭据失效：`code: 401`（HTTP 200），沿用 `contracts/domain/errors.md`。
- 服务未安装或未运行：`search` 可能返回 `code: 500`
  （`exec: "fail2ban-client": executable file not found in $PATH`）；客户端按 `base` 状态
  阻止请求，不把该错误展示为网络失败。
- 权限不足：沿用通用 403 分类，不引导重新登录。
