# R6 · 工具箱清理取证

- 环境：1Panel `v2.5.1`，Ubuntu 24.04 arm64（OrbStack 一次性实例），API-Key 鉴权（管理员）
- 日期：2026-12-01
- 脱敏：未记录 Key、Token；路径仅保留结构性样例

## 1. 扫描（只读）

```
POST /toolbox/scan
```

无请求体，HTTP 200，`data` 为 `dto.CleanData`：

```json
{
  "systemClean": [
    {"id":"<uuid>","label":"1panel_original","type":"1panel_original","size":0,
     "isCheck":false,"isRecommend":true,"canDelete":false,"children":null},
    {"id":"<uuid>","label":"upgrade","type":"upgrade","size":0,
     "isCheck":false,"isRecommend":true,"canDelete":false,"children":null},
    {"id":"<uuid>","label":"agent_packages","type":"agent","size":0,
     "isCheck":false,"isRecommend":true,"canDelete":false,"children":null},
    {"id":"<uuid>","label":"rollback","type":"rollback","size":0,
     "isCheck":false,"isRecommend":true,"canDelete":false,"children":null}
  ],
  "backupClean": [
    {"label":"tmp_backup","type":"tmp_backup","size":0,"canDelete":true},
    {"label":"unknown_backup","type":"unknown_backup","name":"<backup dir>","canDelete":false}
  ],
  "uploadClean": null,
  "downloadClean": null,
  "systemLogClean": [
    {"label":"system_log","type":"system_log","size":5247,"canDelete":false,"children":[
      {"name":"1Panel-2026-11-30.log","type":"system_log","size":3005,
       "isCheck":true,"isRecommend":true,"canDelete":true}
    ]},
    {"label":"task_log","type":"task_log","children":[
      {"name":"Cronjob","type":"task_log","size":12288,"canDelete":true}
    ]},
    {"label":"website_log","type":"website_log","children":[
      {"name":"demo.local","type":"website_log","size":4096,"canDelete":true}
    ]}
  ],
  "containerClean": []
}
```

要点：

- 顶层分类名与原型假设不同：没有 `/tmp`、`/var/tmp`、`/var/cache/apt` 这些项；
  `systemClean` 实际是面板升级残留、回滚文件、Agent 安装包。
- 父节点 `canDelete:false`，可删的是子节点的 `canDelete:true`；`isCheck` 只是面板 Web 的
  默认建议，客户端**不采用**（所有项默认不选）。
- `backupClean`（备份/快照/未知备份）、`systemLogClean`（面板/任务/站点日志）、
  `containerClean`（Docker）虽然部分 `canDelete:true`，按产品规则一律锁定。
- `uploadClean` / `downloadClean` 本次为 `null`。

## 2. 清理

```
POST /toolbox/clean
[]
```

→ `{"code":200,"message":"success","data":null}`。空数组是零变更 no-op。
清理接口**不返回**实际释放量或跳过项，只能清理后重新扫描对比。

上游 `agent/app/service/device_clean.go` 的请求项是 `dto.Clean`：

```go
type Clean struct {
    Name     string `json:"name"`
    Size     uint64 `json:"size"`
    TreeType string `json:"treeType"`
}
```

`TreeType` 决定删除路径，例如：

| treeType | 删除位置 |
| --- | --- |
| `upgrade` | `<base>/1panel/tmp/upgrade/<name>` |
| `agent` | `<base>/1panel/agent/package/<name>` |
| `rollback_app` / `rollback_database` / `rollback_website` | `<base>/1panel/tmp/.../<name>` |
| `tmp_backup` | 本地备份目录 `tmp/`（客户端锁定，不发送） |
| `system_log` / `task_log` / `website_log` | 面板/任务/站点日志（客户端锁定） |
| `images` / `containers` / `volumes` / `build_cache` | Docker（客户端锁定） |

删除函数按 `name` 直接拼接路径，**不会重新校验文件是否仍是扫描时那一个**。因此客户端在提交
前必须重新扫描，只发送 key（`treeType|name`）与大小都仍匹配的项；已变化的项不发送，并在
结果页列出。

## 3. 客户端结论

1. 可清理白名单：`upgrade`、`agent`、`rollback_app`、`rollback_database`、
   `rollback_website`、`rollback_community_restore`，且必须 `canDelete:true`、`size>0`。
2. 锁定：`1panel_original`、全部备份/快照、全部日志、Docker、上传/下载、未知类型。
3. 扫描只读；所有项默认不选，忽略面板 `isCheck`。
4. 预计释放 = 本次实际发送项大小之和；清理后复扫，实际释放 = 发送项原大小 - 复扫后同 key
   项大小（缺失按 0），剩余可清理 = 复扫后的白名单总量。
5. 清理不返回结果，不能用响应判断成功；以复扫为准。

## 4. 2026-12-02 复核（v1.2 §8.1 范围）

同一实例再次扫描，确认各分类节点结构与可删除标记：

| 分类 | 节点 `type` | `name` | `canDelete` | `children` |
|---|---|---|---|---|
| `containerClean` | `images` / `containers` / `volumes` / `build_cache` | `""` | `true` | `null` |
| `backupClean` | `tmp_backup` | `""` | `true` | `null` |
| `backupClean` | `unknown_backup`（app/database/website/snapshot） | 绝对路径 | 有子文件时子项可删 | 文件列表 |
| `systemLogClean` | `system_log` / `task_log` / `website_log` | `""` | `false` | 子项 `canDelete:true` |
| `systemClean` | `1panel_original` | `""` | `false` | 子项可删 |

- Docker 节点没有子项，`name` 为空；`device_clean.go` 的 `images/containers/volumes/build_cache`
  分支忽略 `name`，直接执行整类 prune。
- `tmp_backup` 同样忽略 `name`，删除本地备份 `tmp/` 整个目录。
- `unknown_backup` 使用 `name` 作为完整路径删除；`system_log`/`task_log`/`website_log`
  使用子项名称，空名称会删除整类日志（客户端始终发送子项名称）。
- 结论：客户端可以放开这些类型，但必须保留「默认不选 + 提交前复扫 + 仅发送未变化项」，
  并对 Docker 卷、未关联备份与临时备份目录显示不可恢复警告。
