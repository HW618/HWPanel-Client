# 契约 · 工具箱清理

服务：`/api/v2/toolbox`（`agent/router/ro_toolbox.go`）

## 变更

- 2026-12-01 / R6 / 实机扫描 + 空清理取证；结合上游 `device_clean.go` 确定 `treeType`
  删除语义；面板 v2.5.1 分类与原型假设不一致，客户端只放行面板临时残留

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

## 2. 客户端白名单

可清理（且 `canDelete === true`、`size > 0`）：

- `upgrade`（面板升级包）
- `agent`（Agent 安装包）
- `rollback_app` / `rollback_database` / `rollback_website` / `rollback_community_restore`

锁定、只展示不提交：

- `1panel_original`（旧版本文件）
- 全部 `backupClean`：备份、快照、`tmp_backup`、未知备份
- 全部 `systemLogClean`：面板日志、任务日志、站点日志、审计
- 全部 `containerClean`：Docker 镜像、容器、数据卷、构建缓存
- `uploadClean` / `downloadClean`
- 未知 `type`

面板 v2.5.1 的扫描不包含 `/tmp`、`/var/tmp`、`/var/cache/apt`；客户端不自行拼路径、
不展示不存在的分类。

## 3. 规则

1. 扫描只读；进入结果页时**所有项默认不选**，忽略面板返回的 `isCheck`。
2. 预计释放 = 选中项大小之和；未选中项永不发送。
3. 确认页必须列出选中项、预计释放、影响说明；复选框默认不勾选，未勾选按钮禁用；
   最终提交再经 `useDangerConfirm()`。
4. 提交前重新扫描；只发送 key（`treeType|name`）和 size 都与当前扫描一致的项。
   已变化/已消失的项不发送，并在结果页列出。
5. 清理中按钮 Loading；清理失败不自动重试。
6. 清理后自动复扫：实际释放 = 发送项原大小 − 复扫同 key 项大小（缺失按 0）；
   剩余可清理 = 复扫白名单总量；仍存在的发送项列为「跳过（可能正在使用）」。
7. 取消确认零变更：不调用 `/toolbox/clean`。
8. 不展示面板未返回的字段；不把空结果说成「已清理」。
