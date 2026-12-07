# R9 · `bind_ssl` 上游能力追踪

- **复核日期**：2026-12-07
- **上游仓库**：`1Panel-dev/mcp-1panel`
- **最新 tag / commit**：`v2.0.1` / `5fdb418`（2026-11-19）
- **结论**：**继续禁用 R9**。上游 README 已描述 `bind_ssl`，但同 tag 的 Go 源码没有注册该工具，项目运行时 `tools/list` 也没有它。文档与实现不一致，不能作为解禁依据。

## 1. 本次核查

| 项 | 结果 |
|---|---|
| 最新 release | `v2.0.1`（2026-11-26 发布，commit `5fdb418`） |
| README | `README.md` §Nodes and write outcomes 与 `docs/README.zh-Hans.md` 工具表均列出 `bind_ssl`，并描述前置条件 |
| Go 源码 | `internal/toolset` 共 19 个 `shared.NewTool(...)` 注册；`website.go` 只有 `list_websites` / `create_website` / `get_website` / `list_website_domains` / `get_website_https`，`certificate.go` 只有 `list_ssls` / `create_ssl`；全仓库 Go 源码没有 `bind_ssl` |
| 运行时 | `docs/evidence/roadmap/R8/mcp-read-only.md` 的 `tools/list` 没有 `bind_ssl`，与源码一致 |
| 结论 | README 声称的能力尚未落到 v2.0.1 源码/运行时；R9 保持禁用 |

## 2. 解禁前置条件

R9 只有在以下全部满足后才考虑解禁：

1. 上游发布新 tag（> `v2.0.1`），且 release notes 或源码明确包含 `bind_ssl`。
2. 在固定 tag 的 Go 源码中确认 `bind_ssl` 已注册，并核对面板端点、请求字段与权限级别。
3. 在测试面板的 MCP `tools/list` 中实际看到 `bind_ssl`，记录脱敏响应。
4. 按 R9 验收：仅运行中顶级静态站、首次绑定、逐次确认；拒绝/切换实例/授权失效不执行；提交后回读；审计可追溯。
5. 更新 `contracts/api/ai.md`、`src/core/scope/policy.json` 的 `publishedSlices`、本追踪文档与 R9 证据。

## 3. 复核命令

```sh
git ls-remote --tags https://github.com/1Panel-dev/mcp-1panel.git
# 取最新 tag 后：
git clone --depth 1 --branch <tag> https://github.com/1Panel-dev/mcp-1panel.git /tmp/mcp-1panel
grep -rn 'bind_ssl' /tmp/mcp-1panel --include='*.go'
# 运行时：对测试面板 MCP 端点执行 tools/list，确认 bind_ssl 是否出现
```

> 不要只依据 README 判定可用；以同 tag 源码与运行时 `tools/list` 为准。

## 4. 下次复核触发

- 上游发布 `v2.0.2` 或更高版本；
- 上游 release notes / README 变更提到 `bind_ssl`；
- 面板镜像升级到包含 `bind_ssl` 的 MCP 版本。
