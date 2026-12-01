# servers

服务器注册表与连接流程（T04/T05）：

- `api/serverRegistry.ts`：SQLite 注册表 + SecureStore 凭据。
- `api/connection.ts`：地址拆分、版本兼容性判定、连接尝试工厂。
- `screens/ServersOverviewScreen.tsx`：全部面板总览。
- `screens/ConnectScreen.tsx`：添加/编辑面板、测试连接、验证码 / MFA。

一级 Tab 共用当前面板。入口选择或切换面板时更新该选择；Tab 保留的旧路由参数不会覆盖它。资源详情固定使用打开时传入的面板 ID，不回退到其他面板。编辑连接成功后，仅替换该面板的会话、清除其旧资源缓存，其他面板不受影响。
