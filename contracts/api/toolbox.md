# 契约 · 工具箱、SSH、日志与 Fail2ban

基线：1Panel `v2.5.1`。所有路径均相对于 `/api/v2`。

## 1. 清理

| 方法 | 路径 | 请求 | 响应 |
|---|---|---|---|
| POST | `/toolbox/scan` | `{}` | `CleanData` |
| POST | `/toolbox/clean` | `CleanSubmitItem[]`（仅选中的可删除叶子） | 成功信封 |

```ts
interface CleanNode {
  id: string;
  label: string;
  name: string;
  type: string;
  size: number;
  isCheck: boolean;
  isRecommend: boolean;
  canDelete: boolean;
  children: CleanNode[];
}

interface CleanData {
  systemClean: CleanNode[];     // 含 upgrade：旧版面板升级文件
  backupClean: CleanNode[];
  containerClean: CleanNode[];  // image / container / volume / build_cache
  uploadClean: CleanNode[];
  downloadClean: CleanNode[];
  systemLogClean: CleanNode[];
}

interface CleanSubmitItem {
  treeType: string;
  name: string;
  size: number;
}
```

客户端默认不勾选扫描项。提交前必须二次确认；选中父节点时级联选择其子树，只提交
`canDelete === true` 的选中节点，并映射为 `{treeType, name, size}`。`treeType` 来自节点的 `type`。
清理完成后重新扫描，不把扫描时的估算值冒充实际释放值。

## 2. SSH

| 方法 | 路径 | 请求 | 响应 |
|---|---|---|---|
| POST | `/hosts/ssh/search` | `{}` | `SSHInfo` |
| POST | `/hosts/ssh/operate` | `{operation:'start'|'stop'|'restart'|'enable'|'disable'}` | 成功信封 |
| POST | `/hosts/ssh/log` | 搜索 DTO | `PageResult<SSHHistory>` |

`start` / `stop` 用于本次服务运行状态，`enable` / `disable` 用于开机自启。
APP 本期提供服务启停，可同时展示开机自启状态但不修改自启配置。

SSH 登录日志请求：

```json
{
  "page": 1,
  "pageSize": 50,
  "info": "",
  "Status": "All",
  "startTime": "ISO-8601",
  "endTime": "ISO-8601"
}
```

`Status` 只允许 `All`、`Success`、`Failed`。失败记录通过 `address` 字段连接 Fail2ban 操作。

## 3. Fail2ban

| 方法 | 路径 | 请求 | 响应 |
|---|---|---|---|
| GET | `/toolbox/fail2ban/base` | — | `Fail2banBase` |
| POST | `/toolbox/fail2ban/search` | `{status:'banned'|'ignore'}` | `string[]` |
| POST | `/toolbox/fail2ban/operate/sshd` | `{ips:string[], operate:'banned'|'ignore'}` | 成功信封 |
| POST | `/toolbox/fail2ban/operate` | `{operation:'start'|'stop'|'restart'|'enable'|'disable'}` | 成功信封 |
| POST | `/toolbox/fail2ban/update` | `{key:'maxretry'|'bantime'|'findtime', value:string}` | 成功信封 |

`banned` 对应黑名单，`ignore` 对应白名单。添加和移除均复用
`operate/sshd`：提交目标状态的完整 IP 列表。客户端提交前校验 IPv4、IPv6 或 CIDR。

`operate` 管理服务运行状态与开机自启；`update` 修改检测参数，面板保存后会重启服务。
1Panel v2.5.1 **没有 Fail2ban 安装端点**：`isExist=false` 时客户端只展示未安装提示，
不提供安装按钮，也不得调用不存在的接口。服务操作和参数保存均带 Loading 防抖；
`stop`、`disable` 经 `useDangerConfirm()`。

## 4. 任务用户

| 方法 | 路径 | 响应 |
|---|---|---|
| GET | `/toolbox/device/users` | `string[]` |

容器用户由容器执行能力对应的官方用户接口提供。读取失败时保留“主机用户”模式，
并让用户手工输入容器用户，不把失败静默当作无用户可用。

## 5. 安全与刷新

- SSH 停用、Fail2ban 名单修改和清理均使用 `useDangerConfirm()`。
- 写操作全部带 Loading 防抖，并阻止重复提交。
- 每个查询键包含 `serverId`，切换实例立即隔离数据。
- SSH 失败 IP 加入黑名单后刷新当前黑名单；保留当前实例和日志页。
