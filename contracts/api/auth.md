# 契约 · 鉴权与会话

服务：`/api/v2/core/auth`
源码依据：`core/router/ro_base.go`、`core/app/auth/api_auth.go`、`frontend/src/api/index.ts`

## 变更

- 2026-11-27 / T05 / 初版
- 2026-11-27 / T05 / **U1 已解**：入口不是 URL 前缀，是登录请求头；补会话语义（Cookie + CSRF）；U4 结论更新
- 2026-11-30 / T05 / **真实 v2.5.1 复核**：补登录密码加密、`language/authMethod/authSource`、`needCaptcha`、`mfalogin`、版本探测与 API-Key 真实错误文案

## 1. 基址

- `baseURL = /api/v2`（前端 `.env.production` / `.env.development` 均为该值，已核实）
- 核心接口在 `/api/v2/core/**`，业务在 `/api/v2/**`
- **入口不进 URL**（见 §4）

## 2. 端点

| 标记 | 方法 | 路径 | 用途 |
|---|---|---|---|
| ✅ | GET | `/core/auth/setting` | 登录策略：验证码/MFA 是否开启，用于预渲染 |
| ✅ | GET | `/core/auth/captcha` | 图形验证码（图片 + 标识） |
| ✅ | POST | `/core/auth/login` | 用户名密码登录 |
| ✅ | POST | `/core/auth/mfalogin` | MFA 登录（6 位 TOTP） |
| ✅ | POST | `/core/auth/mfa` | 已登录会话内 MFA |
| ✅ | GET | `/core/auth/current` | 当前用户 |
| ✅ | POST | `/core/auth/logout` | 登出 |

## 3. 两种认证模式

### 3.1 API-Key（无会话）

```
1Panel-Token             : <API-Key>     ← 上游源码中的 token 头名，落地前用真实面板复核
1Panel-Timestamp         : <unix 秒>
1Panel-Signature-Version : <签名版本>
```

- 签名算法（源码 `core/app/auth/api_auth.go`，**已在真实面板跑通**）：
  - `v1` / `md5`：`token = md5("1panel" + apiKey + timestamp)`
  - `hmac-sha256`：`token = HMAC(key=apiKey, msg="1panel:" + timestamp)`，HMAC 用 SHA-256
  - token 头名的字面量以 `core/app/auth/api_auth.go` 第 51 行 `c.GetHeader(...)` 为准；若与本文件显示不一致，以源码为准
  - `1Panel-Signature-Version` 不填则两种都接受；建议显式填 `v1`。
- 时间戳：Unix **秒**；服务端要求 `ts ≤ now+60` 且 `now-ts ≤ validity*60+60`。
- 失败 key：`ErrApiConfigStatusInvalid`（未启用 API 接口）、`ErrApiConfigKeyTimeInvalid`、`ErrApiConfigKeyInvalid`、`ErrApiConfigIPInvalid`。
- **v2.5.1 实测**实际返回的是英文文案（HTTP 200，包络 `code: 401`）：
  - `API access disabled` → 面板未启用 API 接口
  - `Invalid API key` → key 无效或签名不匹配
  - `Invalid API timestamp` → 时间戳过新/过期
  - `The API request IP is not on the whitelist` → IP 不在白名单
- 单面板 API 认证读取的是设置项 `ApiKey`（由 `POST /core/auth/api/update` 保存，`apiInterfaceStatus: "Enable"`）；
  `/core/auth/api/keys/*` 属于多 key 管理，单面板旧版中间件不读取。
- API-Key 模式**不走 Cookie/CSRF**（无会话），也**不需要** `EntranceCode`（已实测）。
- SSE 日志端点在 API-Key 模式下同样可用（已实测）。

### 3.2 用户名密码（会话）

```
POST /core/auth/login      → Set-Cookie（会话）
POST /core/auth/mfalogin   → 完成两步验证
```

会话是 **Cookie 会话**（前端 `withCredentials: true` 已核实），因此客户端必须：

1. **每个服务器一个独立 Cookie 罐**（RN 的 `fetch` 不自动持久化 Cookie，必须由 `PanelTransport` 实现）。
2. 非 GET/HEAD/OPTIONS/TRACE 请求，从 Cookie 读 `pcsrftoken`，放进 `X-CSRF-Token` 头（前端行为）——**漏了会被 CSRF 中间件拒绝**。
3. 所有请求带 `Accept-Language`（我们固定 `zh-CN`）。

登录请求体（v2.5.1 实测）：

```json
{
  "name": "<username>",
  "password": "<加密串>",
  "captcha": "<可选>",
  "captchaID": "<可选>",
  "authMethod": "session",
  "authSource": "local",
  "language": "zh"
}
```

- `language` 必填；缺失返回 `400 Login.Language required`。
- `password` **不能**发明文。面板在 `GET /core/auth/setting` 上通过
  `Set-Cookie: panel_public_key=<urlencoded-base64(PEM)>` 下发 RSA 公钥；
  客户端用 16 字节随机数生成 32 位小写 hex 的 `nonce`，然后：
  `base64(RSA_PKCS1_v1_5(nonce)) : base64(iv) : base64(AES-256-CBC(password, key=utf8(nonce), iv=random16))`
  （Base64 为标准表；AES 为 256 位、PKCS#7）。
- 缺少公钥 Cookie 时上游回退明文；v2.5.1 实测明文登录返回 `ErrAuth`，因此有 Cookie 必须加密。
- 登录成功响应：`{name, role, token, mfaStatus: "Disable"|"Enable", mfaSession}`。
  `mfaStatus === "Enable"` 时需再调 `POST /core/auth/mfalogin`。

MFA 请求体（v2.5.1 实测）：

```json
{ "sessionId": "<登录响应的 mfaSession>", "code": "123456", "authMethod": "session" }
```

## 4. 安全入口（Entrance）— U1 已解

入口**不是** URL 路径前缀，也不是普通 Cookie 依赖，而是：

> 在登录类请求上携带请求头 `EntranceCode: base64(entrance)`。

**v2.5.1 实测**：原始值会被拒绝（`Security entrance information error`），必须 base64；
登录成功后服务端下发的 `SecurityEntrance` Cookie 供后续请求使用，因此其余请求不带头也能通过。

前端只在以下请求上设置该头（已核实）：

```
/core/auth/login  /core/auth/mfalogin
/core/auth/passkey/begin  /core/auth/passkey/finish
/core/auth/oidc/begin     /core/auth/oidc/finish
/core/auth/saml2/begin    /core/auth/saml2/finish
```

契约要求：

- 服务器配置持有 `entrance?: string`，规范化（去首尾斜杠与空白）。
- 只在上述登录类请求上附加 `EntranceCode`；**不要**给所有请求都加。
- 入口错误 → `kind: 'entrance'`，文案引导补填。
- 实际面板若与源码行为不一致（例如 v2.5.x 某小版本改成 Cookie 校验），只改 `PanelTransport` 的 header 注入逻辑，业务层不动。

## 5. 版本探测（U4）— 已实测

`GET /dashboard/base/os` 只返回 `os / platform / platformFamily / kernelArch / kernelVersion / diskSize`，**不含面板版本**（已核实接口定义）。

**v2.5.1 实测**：`POST /settings/search`，请求体 `{}`，返回 `data.systemVersion = "v2.5.1"`。该请求是 POST，登录会话下必须带 `X-CSRF-Token`；API-Key 模式不需要。
- 版本探测失败不得阻塞连接；
- 拿不到版本时跳过兼容提示，不要显示"未知版本"这类噪音。

## 6. 客户端类型

```ts
export type AuthMode = 'api-key' | 'password';

export interface LoginPolicy {          // ✅ v2.5.1 实测
  captchaEnabled: boolean;             // 来源：GET /core/auth/setting 的 needCaptcha
  mfaEnabled: boolean;                 // setting 不返回；以登录响应 mfaStatus 为准
}

export interface ConnectTestResult {
  ok: boolean;
  panelVersion?: string;
  hostname?: string;
  error?: PanelError;
}

export interface Session {
  cookies: Record<string, string>;   // 由 PanelTransport 的 Cookie 罐维护
  csrfToken?: string;                // = cookies['pcsrftoken']
}
```

```ts
// GET /core/auth/captcha — v2.5.1 实测
interface CaptchaPayload {
  captchaID: string;   // 登录时回填为 captchaID
  imagePath: string;   // 已是 data:image/png;base64,...，可直接渲染
  captchaLength: number;
}
```

## 7. 必测错误场景（AC-02）

| 场景 | kind | 文案要点 | v2.5.1 实际响应 |
|---|---|---|---|
| 网络不可达/超时 | `network` / `timeout` | 检查网络与该地址端口 | 原生层错误 |
| 自签名证书且开关关闭 | `tls` | 提示开启"允许自签名证书"并显示风险 | 原生层错误 |
| 入口缺失/错误 | `entrance` | 引导补填安全入口 | `Security entrance information error, check and try again!` |
| API-Key 被拒 | `auth` + `ErrApiConfigKeyInvalid` | 检查密钥、启用状态 | `Invalid API key` |
| API 接口未启用 | `auth` | 去 Web 端启用 | `API access disabled` |
| IP 不在白名单 | `forbidden-ip` | 检查面板 API 白名单 | `The API request IP is not on the whitelist` |
| 时间戳过期 | `clock-skew` | 检查本机时间同步 | `Invalid API timestamp` |
| 需要验证码 | `captcha` | 弹窗取码，可刷新 | `ErrCaptchaCode` |
| 需要 MFA | `mfa` | 6 位动态码弹窗 | 登录响应 `mfaStatus: "Enable"` |
| 密码错误 | `auth` | 检查用户名/密码 | `ErrAuth` |
| CSRF 失败 | `auth` | 内部刷新 Cookie 后重试一次，仍失败则重新登录 | HTTP 403 `CSRF token invalid` |

## 8. 禁止

- 不得把密码、API-Key、Cookie、Token 写进任何日志/崩溃上报/Metro console。
- 不得在未开启"允许自签名"时静默接受坏证书。
- 不得把入口拼进 URL——源码行为是请求头。
