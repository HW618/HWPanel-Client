# R2 · 单条代理规则 取证

- 环境、鉴权、限制同 [`website-create.md`](./website-create.md)。
- 测试站点：`r2-check.local`（新建的反向代理站，`id = 3`）。

## 1. 读取规则

```
POST /websites/proxies
{"id":3}
```

响应（核实，截取关键字段）：

```json
{
  "code": 200,
  "message": "",
  "data": [
    {
      "id": 3,
      "operate": "",
      "enable": true,
      "cache": false,
      "cacheTime": 0,
      "cacheUnit": "",
      "serverCacheTime": 0,
      "serverCacheUnit": "",
      "name": "root",
      "modifier": "^~",
      "match": "/",
      "proxyPass": "http://127.0.0.1:8080",
      "proxyHost": "$host",
      "content": "location ^~ / {\n    proxy_pass http://127.0.0.1:8080; \n    proxy_set_header Host $host; \n    …\n}",
      "filePath": "/opt/1panel/www/sites/r2-check.local/proxy/root.conf",
      "replaces": null,
      "sni": false,
      "proxySSLName": "$proxy_host",
      "sslVerify": false,
      "cors": false,
      "allowOrigins": "",
      "allowMethods": "",
      "allowHeaders": "",
      "allowCredentials": false,
      "preflight": false
    }
  ]
}
```

要点：

- 新建代理站默认生成一条 `match = "/"` 的 `root` 规则。
- `content` 是面板生成的完整 nginx location 块（含 10 余条 `proxy_set_header`、
  `proxy_ssl_server_name off` 等）。客户端**不能自行拼接**，必须原样回传。
- 静态站的该端点为 `data: null` 或空数组，解析层统一成 `[]`。

## 2. 修改一条规则

```
POST /websites/proxies/update
{
  "id": 3,
  "operate": "edit",
  "name": "root",
  "match": "/v2",
  "modifier": "^~",
  "proxyPass": "http://127.0.0.1:9090",
  "proxyHost": "$host",
  "proxySSLName": "$proxy_host",
  "cache": false,
  "cacheTime": 0,
  "serverCacheTime": 0,
  "serverCacheUnit": "",
  "enable": true,
  "filePath": "/opt/1panel/www/sites/r2-check.local/proxy/root.conf",
  "content": "<读取到的 content 原样>",
  "replaces": null,
  "sni": false,
  "sslVerify": false,
  "cors": false
}
```

成功：`{ "code": 200, "message": "success", "data": null }`。

回读 `POST /websites/proxies {"id":3}`：

- `match` 变为 `/v2`，`proxyPass` 变为 `http://127.0.0.1:9090`；
- `content` 同步重写为 `location ^~ /v2 { proxy_pass http://127.0.0.1:9090; … }`；
- `name` / `filePath` 保持 `root` / `root.conf`。

结论：

- 修改以整条规则提交，**必须携带全部字段并回读**；客户端只允许改 `match` 与 `proxyPass`。
- 只有 `cache`/`cors`/`sni`/`sslVerify`/`replaces` 全为默认、且 `content` 不含
  `rewrite`/`sub_filter`/`auth_basic` 等高级指令时，才展示编辑表单；否则只读。
- 规则被他人修改时，服务端不会返回版本号；保存后比对回读值，不一致提示“已被他人修改”。

## 3. 失败响应

| 场景 | 包络 | 客户端处理 |
| --- | --- | --- |
| 缺少 `id` | `code: 400`，`WebsiteProxyReq.ID required` | 参数错误提示 |
| 路径重复（同名规则） | 上游 `ErrNameIsExist` / `name is exist` | `ruleConflict` 文案 |
| Key 错误 | `code: 401` | 会话/凭据错误 |

> 路径重复与并发旧值未在真实面板复现；分类函数同时接受中英文关键字，未取证分支只做降级文案。

## 4. 清理

证据结束后删除测试站点（见 `website-create.md` §4），读回列表只剩 `demo.local`。
