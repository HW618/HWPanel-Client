# websites · 网站（T12）

## 结构

```
api/
  websites.ts   网站列表、详情、分组、启停、删除、PEM 证书上传/删除与自动续签
  parse.ts      面板载荷 → WebsiteSummary / WebsiteDetail / WebsiteDomain / WebsiteSsl
  types.ts
labels.ts       type 文案映射、证书日期格式化（UTC）
hooks/          列表（跟随刷新频率轮询）、详情（证书仅在已配置 HTTPS 时请求）
components/    WebsiteCard
screens/       Websites（独立功能页）、WebsiteDetail
```

## 约束

- **管理入口**：列表和详情进入网站管理页，支持官方 v2.5.1 接口提供的静态/反向代理创建、基础编辑、启停、删除和 PEM 证书管理。
- **范围边界**：高级 Nginx 规则、证书申请、DNS 挑战和主从推送仍由 1Panel Web 端处理。
- 面板以 Go 零值日期 `0001-01-01` 表示「无证书」；解析为 `sslDaysLeft: null`，且
  详情页**不调用** `/websites/ssl/website/:id`（上游会报错）。
- SSL 文案与配色统一走 `src/core/status` 的 `sslStatus(daysLeft)`：
  `>30` 绿、`1–30` 琥珀、`已过期` 红、`未开启` 灰。
- 列表搜索为本地过滤（域名 / 别名 / 备注），筛选：全部 / 运行中 / 已停止 / 证书预警。
- 证书预警 = `sslDaysLeft != null && sslDaysLeft <= 30`；概览最近告警与证书预警筛选同口径。
- 详情页提供网站与证书管理入口；高级配置仍引导用户前往 1Panel Web 端处理。
