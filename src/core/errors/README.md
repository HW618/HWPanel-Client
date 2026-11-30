# core/errors

统一错误目录（T05）：把传输包络、原生网络错误和上游业务 key 收敛为
`PanelError`，中文文案集中在 `src/core/i18n` 的 `errors.*`。

v2.5.1 实测文案已纳入分类：`API access disabled`、`Invalid API key`、
`Invalid API timestamp`、`The API request IP is not on the whitelist`、
`Security entrance information error`、`ErrAuth`、`ErrCaptchaCode`。
