# R7 · SSH 只读状态取证

- 环境：1Panel `v2.5.1`，Ubuntu 24.04 arm64（OrbStack 一次性实例），API-Key 鉴权（管理员）
- 时间：2026-12-02
- 脱敏：未记录 Key、Token；面板进程用户保留为 `root`（非凭据）

## 1. 端点

| 方法 | 路径 | 请求体 | 结果 |
|---|---|---|---|
| POST | `/hosts/ssh/search` | 无 | ✅ 返回 `dto.SSHInfo` |

上游 `agent/app/api/v2/ssh.go` 同时存在 `/hosts/ssh/operate`、`/hosts/ssh/update`、
`/hosts/ssh/file/load` 等写端点；本切片**不调用**，只做只读展示。

## 2. sshd 未安装 / 配置缺失

宿主机初始未安装 `openssh-server`，`/etc/ssh/sshd_config` 不存在：

```json
{
  "autoStart": true,
  "isExist": false,
  "isActive": false,
  "message": "open /etc/ssh/sshd_config: no such file or directory",
  "port": "22",
  "listenAddress": "",
  "passwordAuthentication": "yes",
  "pubkeyAuthentication": "yes",
  "permitRootLogin": "yes",
  "useDNS": "yes",
  "currentUser": "root"
}
```

- `isExist=false` 时其余字段只是服务端默认值，**不是实际配置**；界面只能展示
  「SSH 服务不可用」+ `message`，不能据此渲染「公钥认证已启用」。
- `message` 是本地文件路径类信息，可直接展示给 owner；不含凭据。

## 3. sshd 已安装并运行

安装 `openssh-server` 后同一请求：

```json
{
  "autoStart": true,
  "isExist": true,
  "isActive": true,
  "message": "",
  "port": "22",
  "listenAddress": "",
  "passwordAuthentication": "yes",
  "pubkeyAuthentication": "yes",
  "permitRootLogin": "yes",
  "useDNS": "yes",
  "currentUser": "root"
}
```

字段语义（与上游 `dto.SSHInfo` 一致）：

| 字段 | 类型 | 语义 |
|---|---|---|
| `autoStart` | bool | sshd 是否开机自启 |
| `isExist` | bool | `/etc/ssh/sshd_config` 是否存在 |
| `isActive` | bool | 服务是否运行中 |
| `message` | string | 读取失败原因；成功时为空 |
| `port` | string | 配置端口，默认 `"22"` |
| `listenAddress` | string | 配置的监听地址；空表示未显式指定 |
| `passwordAuthentication` / `pubkeyAuthentication` / `permitRootLogin` | string | sshd 原始指令值（`yes` / `no` / `prohibit-password` 等） |
| `useDNS` | string | `yes` / `no` |
| `currentUser` | string | 面板进程运行用户，**不是** SSH 登录用户 |

**未返回**：运行时长、`MaxAuthTries`、`AllowUsers`、监听套接字列表。原型中的这些字段
一期不展示，也不从 `/proc` 或 `ss` 自行推断。

## 4. 登录记录（复用 R4）

`POST /hosts/ssh/log`，`{"Status":"All","page":1,"pageSize":3}`。制造一次失败登录后（用户名替换为占位值 `ssh-probe`）：

```json
{
  "total": 1,
  "items": [
    {
      "date": "2026-12-02T00:11:57+08:00",
      "dateStr": "2026 Dec 2 00:11:57",
      "area": "Intranet ",
      "user": "ssh-probe",
      "authMode": "",
      "address": "192.168.139.3",
      "port": "54336",
      "status": "Failed",
      "message": "Invalid user ssh-probe from 192.168.139.3 port 54336"
    }
  ]
}
```

- `status` 实测 `Success` / `Failed`；`authMode` 在无效用户场景为空。
- `port` 是客户端源端口，不是 sshd 监听端口，界面不作为服务端口展示。
- 库中无记录时 `items: null`，按空列表处理。
- 全部记录入口仍走日志中心 `source=ssh-login`，不新建查询。

## 5. 失败

- 未带凭据：`{"code":401,"message":"用户未登录: 当前会话已过期！","data":null}`（HTTP 200）。
- 错误路径：`404` 包络；客户端只按契约路径调用，不做路径猜测。
