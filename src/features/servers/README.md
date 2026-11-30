# servers

服务器注册表与连接流程（T04/T05）：

- `api/serverRegistry.ts`：SQLite 注册表 + SecureStore 凭据。
- `api/connection.ts`：地址拆分、版本兼容性判定、连接尝试工厂。
- `screens/ServersOverviewScreen.tsx`：全部面板总览。
- `screens/ConnectScreen.tsx`：添加/编辑面板、测试连接、验证码 / MFA。
