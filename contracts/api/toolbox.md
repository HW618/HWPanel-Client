# 契约 · 工具箱清理

服务：`/api/v2/toolbox`（`agent/router/ro_toolbox.go`）

## 变更

- 2026-12-01 / R6 / 实机扫描 + 空清理取证；结合上游 `device_clean.go` 确定 `treeType`
  删除语义；面板 v2.5.1 分类与原型假设不一致，客户端只放行面板临时残留
- 2026-12-02 / R6 / 按路线图 v1.2 §8.1 放开系统、备份、日志、Docker 与上传/下载类；
  仍忽略面板 `isCheck`、默认不选，提交前重新扫描并只发送未变化项。Docker 按整类资源
  提交（`images` / `containers` / `volumes` / `build_cache`），不可单选单个镜像或容器。

## 1. 端点

| 标记 | 方法 | 路径 | 用途 |
|---|---|---|---|
| ✅ | POST | `/toolbox/scan` | 只读扫描，无请求体 |
| ✅ | POST | `/toolbox/clean` | 清理选中的项，请求体为 `dto.Clean[]` |

一期只调用这两个。SSH、Clam、FTP、设备等工具箱端点不在一期范围。

### 请求 / 响应（实测）

```
POST /toolbox/scan
→ data: dto.CleanData
```

```ts
export interface CleanTree {
  id: string;
  label: string;
  type: string;
  name: string;
  size: number;              // bytes
  isCheck: boolean;          // 面板 Web 默认建议；客户端忽略
  isRecommend: boolean;
  canDelete: boolean;
  children: CleanTree[] | null;
}

export interface CleanData {
  systemClean: CleanTree[] | null;
  backupClean: CleanTree[] | null;
  uploadClean: CleanTree[] | null;
  downloadClean: CleanTree[] | null;
  systemLogClean: CleanTree[] | null;
  containerClean: CleanTree[] | null;
}
```

```
POST /toolbox/clean
[{"name":"<child name>","size":1234,"treeType":"upgrade"}]
→ data: null
```

- `treeType` 决定删除路径（见 `docs/evidence/roadmap/R6/toolbox-scan.md` §2）。
- 响应不返回实际释放量、跳过项；只能清理后重新扫描。
- 空数组是零变更 no-op。

## 2. 客户端可选项

可清理（`canDelete === true` 且 `size > 0`，均**默认不选**）：

| 分组 | treeType | 语义 |
|---|---|---|
| 面板临时文件 | `upgrade`、`agent`、`rollback_app`、`rollback_database`、`rollback_website`、`rollback_community_restore` | 升级包、Agent 安装包、回滚临时目录 |
| 面板旧版本文件 | `1panel_original` | 旧版本迁移/快照恢复前留存的文件 |
| 备份与快照 | `tmp_backup`、`unknown_backup` | 本地备份 `tmp/` 整个目录；未登记备份文件（`name` 为绝对路径） |
| 日志与审计 | `system_log`、`task_log`、`website_log` | 面板日志、任务日志、站点日志 |
| Docker 资源 | `images`、`containers`、`volumes`、`build_cache` | **整类清理**：未使用镜像、停止容器、未使用卷、构建缓存 |
| 上传/下载文件 | `upload*`、`download*`、`app_tmp_download_version` | 上传/下载临时文件 |

锁定、只展示不提交：

- `canDelete !== true` 或 `size === 0` 的父节点；
- 未知 `treeType`；
- 扫描未返回的分类（客户端不自行拼路径）。

Docker 节点的 `name` 为空，清理函数忽略名称并执行整类 prune；客户端不得把
“选中一个镜像”表达成可单独删除某个镜像。

面板 v2.5.1 的扫描不包含 `/tmp`、`/var/tmp`、`/var/cache/apt`；客户端不展示不存在的分类。

## 3. 规则

1. 扫描只读；进入结果页时**所有项默认不选**，忽略面板返回的 `isCheck`。
2. 预计释放 = 选中项大小之和；未选中项永不发送。
3. 确认页必须列出选中项、预计释放、影响说明；Docker 卷、未关联备份与 `tmp_backup`
   必须显示不可恢复警告。最终提交再经 `useDangerConfirm()`。
4. 提交前重新扫描；只发送 key（`treeType|name`）和 size 都与当前扫描一致的项。
   已变化/已消失的项不发送，并在结果页列出。
5. 清理中按钮 Loading；清理失败不自动重试。
6. 清理后自动复扫：实际释放 = 发送项原大小 − 复扫同 key 项大小（缺失按 0）；
   剩余可清理 = 复扫可选总量；仍存在的发送项列为「跳过（可能正在使用）」。
7. 取消确认零变更：不调用 `/toolbox/clean`。
8. 不展示面板未返回的字段；不把空结果说成「已清理」。
