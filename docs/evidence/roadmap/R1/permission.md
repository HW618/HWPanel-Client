# R1 证据 · 错误分类与路由灰度

- 环境：1Panel `v2.5.1`，Ubuntu 24.04 arm64（OrbStack 容器机），API-Key 鉴权（管理员）
- 日期：2026-12-01
- 脱敏：未记录 Key、Token、Cookie、完整日志

## 1. 统一包络

未带凭据访问 `/api/v2/dashboard/base/os`：

```
HTTP 200
{"code":401,"message":"API 接口时间戳错误","data":null}
```

确认：HTTP 恒为 200，错误只看 `code`。与 `contracts/README.md §5` 一致。

带正确签名访问同一端点：

```
HTTP 200
{"code":200,"message":"","data":{...}}
```

## 2. 权限错误样例

当前仅持有管理员 API-Key，未取得低权限账号，无法在真实面板制造 `code:403`。
因此 R1 的 403 映射先按契约实现，并由单测覆盖：

- `code:403` / `permission|forbidden|denied|权限不足` → `permission`（不可重试、不引导重新登录）
- `unsupported|not supported|版本不支持` → `unsupported`
- `code:401` 且无权限文案 → 仍为 `auth` 会话过期

**待补**：owner 提供只读/最小权限账号后，抓取一条真实 403 包络并回填本节。
在补齐前，M2–M5 不得以「权限不可读」为理由隐藏真实错误；UI 仍要区分网络/401/403/版本。

## 3. 路由灰度

- `policy.json` 新增 `sliceRoutes` + `publishedSlices`，R1 的 `publishedSlices` 为空。
- 回归：`/(tabs)/website/new`、`/(tabs)/logs`、`/ai` 均不可达；`scope:check` 对未发布切片给出
  `route belongs to unpublished slice Rxx`。
