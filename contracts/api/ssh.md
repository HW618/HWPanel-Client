# 契约 · SSH 只读状态

服务：`/api/v2/hosts/ssh`（`agent/router/ro_host.go` / `agent/app/api/v2/ssh.go`）

## 变更

- 2026-12-02 / R7 / 初版：在 v2.5.1 真实面板取证 `POST /hosts/ssh/search`；
  同时记录「sshd 未安装」与「已运行」两种响应

## 1. 端点

| 标记 | 方法 | 路径 | 用途 |
|---|---|---|---|
| ✅ | POST | `/hosts/ssh/search` | 读取 sshd 服务状态与认证配置 |

**不调用**（上游存在但一期只读）：`/hosts/ssh/operate`（启动/停止/开机自启）、
`/hosts/ssh/update`（改端口/认证开关）、`/hosts/ssh/file/load`、
`/hosts/ssh/file/update`（原始配置）、`/hosts/ssh/cert`、`/hosts/ssh/log/clean`。

### 请求 / 响应（实测）

```
POST /hosts/ssh/search
（无请求体）
→ data: SSHInfo
```

```ts
export interface SSHInfo {
  autoStart: boolean;         // sshd 开机自启
  isExist: boolean;           // /etc/ssh/sshd_config 是否存在
  isActive: boolean;          // 服务是否运行中
  message: string;            // 读取失败原因；成功时为空
  port: string;               // 配置端口，默认 "22"
  listenAddress: string;      // 配置的监听地址；空 = 未显式指定
  passwordAuthentication: string; // sshd 原始值 yes / no / ...
  pubkeyAuthentication: string;
  permitRootLogin: string;
  useDNS: string;
  currentUser: string;        // 面板进程用户，不是 SSH 登录用户
}
```

**未返回**：运行时长、`MaxAuthTries`、`AllowUsers`、实际监听套接字。客户端不展示、
不从 `/proc`、`ss` 或日志自行推断。

## 2. 展示规则

1. `isExist === false`：只展示「SSH 服务不可用」+ `message`；其余字段是服务端默认值，
   不得渲染成实际配置。
2. `isExist === true`：展示运行状态（`isActive`）、开机自启（`autoStart`）、端口
   （`port`）、监听地址（空 → 「未指定」）、四项认证策略的原始值。
3. 认证值 `yes` → 启用、`no` → 禁用、其他（如 `prohibit-password`）原样展示。
4. `currentUser` 标注为「面板进程用户」，不称为 SSH 用户。
5. 写操作入口禁用并说明需要独立恢复通道：改端口、停止服务、关闭公钥认证、编辑原始配置。
   本页不提供终端、命令执行、文件浏览。

## 3. 登录记录（复用 R4）

- 最近登录走 `POST /hosts/ssh/log`（`contracts/api/logs.md`），`pageSize` ≤ 20。
- `status` 实测 `Success` / `Failed`；`authMode` 可能为空，按「—」展示。
- 返回里的 `port` 是客户端源端口，不作为服务端口展示。
- 「全部记录」跳转日志中心 `/(tabs)/logs?source=ssh-login`，不新建查询。
- 无记录时 `items: null`，按空列表处理。

## 4. 错误

- 未登录/凭据失效：`code: 401`（HTTP 200），沿用 `contracts/domain/errors.md`。
- 读取配置失败：`isExist=false` + `message`，仍是 `code: 200`；不误报为网络错误。
