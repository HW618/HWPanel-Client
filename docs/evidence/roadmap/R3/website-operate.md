# R3 · 单站启停 取证

- 日期：2026-12-01；面板 **v2.5.1**，环境与限制同 [`R2/website-create.md`](../R2/website-create.md)。
- 测试站点：`r3-check.local`（反向代理站，`id = 4`）。

## 请求

```
POST /websites/operate
{"id":4,"operate":"stop"}
```

成功：`{ "code": 200, "message": "success", "data": null }`。

`GET /websites/4` 回读：`status = "Stopped"`，`protocol` 仍为 `HTTP`。

```
POST /websites/operate
{"id":4,"operate":"start"}
```

回读：`status = "Running"`。

## 结论

- 只接受 `start` / `stop`（上游常量 `StartWeb` / `StopWeb`），无需重启 OpenResty。
- 客户端在写入后用 `GET /websites/:id` 回读 `status`，与目标不一致时提示「回读状态尚未更新」。
- 影响范围仅当前站点；不提供全局重载。
- 404/权限/超时未在本实例覆盖；Key 错误返回 `code: 401`。
