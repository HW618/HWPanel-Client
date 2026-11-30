# core/auth

连接与会话层（T05）：

- `ConnectionAttempt`：交互式测试连接，负责登录策略、验证码、MFA 与会话 Cookie。
- `PanelSession`：已保存服务器的请求入口，401 时用 SecureStore 中的凭据静默重登一次。
- `passwordEncryption`：v2.5.1 登录密码加密（面板 RSA 公钥 Cookie + AES-256-CBC），
  已用真实面板验证；缺少公钥 Cookie 时按上游行为回退明文。
- `parse.ts`：契约中的登录字段集中做兼容解析；`needCaptcha` / `captchaID` /
  `imagePath` / `systemVersion` 已在 v2.5.1 实测。

传输细节（签名、EntranceCode、CSRF）留在 `src/core/transport`。
