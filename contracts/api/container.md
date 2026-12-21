# 契约 · 容器

服务：`/api/v2/containers`（`agent/router/ro_container.go`）

## 变更

- 2026-11-27 / T08 / 初版，端点已核实，响应字段待回填
- 2026-11-30 / T08 / 实测 v2.5.1 回填 `search`/`info`/`status` 字段；`operate` 的删除线值为 `remove`（无 `force` 字段）；日志 SSE 已验证
- 2026-12-21 / fix/nav-blank-container-detail / 详情网络与挂载卷改为结构化类型（不再拼字符串）；`networks[].ipv6` 兜底取 IP；实测 v2.5.1 `/containers/info` 的 `volumes` 项为 `{type, sourceDir, containerDir, mode, shared}`，解析按 `sourceDir/containerDir/mode` 映射并移除未命中别名

## 1. 端点

| 标记 | 方法 | 路径 | 用途 |
|---|---|---|---|
| ✅ | POST | `/containers/search` | 分页列表（含状态/名称过滤） |
| ✅ | POST | `/containers/list` | 全量列表 |
| ✅ | GET | `/containers/status` | 状态汇总（Tab 徽标/筛选计数） |
| ✅ | POST | `/containers/info` | 容器详情（端口/卷/网络/环境变量） |
| ✅ | POST | `/containers/inspect` | 原始 inspect（详情补全） |
| ✅ | POST | `/containers/operate` | 启动 / 停止 / 重启 / 删除 |
| ✅ | POST | `/containers/item/stats` | 单个容器实时 CPU/内存 |
| ✅ | GET | `/containers/list/stats` | 列表批量统计 |
| ✅ | GET | `/containers/search/log` | **SSE 日志流**（详见 §4） |
| ✅ | POST | `/containers/download/log` | 日志下载（一期不用，留作后续） |

未列入契约的端点（创建、更新、镜像、网络、卷、文件、commit、prune 等）**一期禁止调用**。

## 2. 客户端类型

```ts
export type ContainerState = 'running' | 'stopped' | 'restarting' | 'exited' | 'dead';
export type ContainerFilter = 'all' | 'running' | 'stopped' | 'abnormal';

export interface ContainerSummary {
  id: string; name: string; image: string; tag: string;
  state: ContainerState;
  ports: { host: string; container: string; protocol: 'tcp'|'udp' }[];
  stats?: { cpuPercent: number; memMB: number; memPercent: number };
}

export interface ContainerDetail extends ContainerSummary {
  created: string; restartPolicy: string;
  /** 每个网络的分配地址；`ip` 为 IPv4（缺失时按 ipv6、search 的 network[] 顺序兜底，仍缺失为 ''）。 */
  networks: { name: string; ip: string }[];
  /** 挂载卷：source=宿主机路径/卷名，target=容器内路径，mode=读写模式（如 rw/ro，缺失为 ''）。 */
  mounts: { source: string; target: string; mode: string }[];
  envs: { key: string; value: string; sensitive: boolean }[];
}

export type ContainerAction = 'start' | 'stop' | 'restart' | 'remove';
```

> 删除的线上值就是 `remove`（`dto.ContainerOperation` 校验 `oneof=up start stop restart kill pause unpause remove`），
> 契约早期写的 `delete` 只是 UI 文案，不是请求值。

## 2.1 实测返回

`POST /containers/list` → `[{ "name": "3x-ui", "state": "running" }, ...]`（只有 name/state，用于选择器）

`GET /containers/status` →

```json
{"created":0,"running":3,"paused":0,"restarting":0,"removing":0,"exited":0,
 "dead":0,"containerCount":3,"composeCount":3,"composeTemplateCount":0,
 "imageCount":3,"networkCount":4,"volumeCount":0,"repoCount":1}
```

状态枚举因此确认为：`created / running / paused / restarting / removing / exited / dead`，与 `domain/status-mapper.md` 一致。

`POST /containers/search`（实测 v2.5.1）请求体必须带 `state`（列表用 `"all"`），以及
`page`、`pageSize`、`orderBy`（`createdAt` 等）、`order`（`ascending|descending`）：

```json
{"total":7,"items":[{
  "containerID":"f6f842…","name":"1Panel-openresty-ZPJC",
  "imageID":"cee31c…","imageName":"1panel/openresty:1.31.9.1-2-1-noble",
  "createTime":"2026-11-30 19:56:38","state":"running","runTime":"Up 23 minutes",
  "network":["172.19.0.2"],"ports":["127.0.0.1:6379->6379/tcp"],
  "isFromApp":true,"isFromCompose":true,"appName":"OpenResty","appInstallName":"openresty",
  "isPinned":false,"description":"","hasUpdate":false,"latestVersion":"","targetImage":""
}]}
```

- 客户端映射：`id←containerID`、`image←imageName`、`createdAt←createTime`、`ports←ports[]`。
- `ports` 行形如 `0.0.0.0:8091->80/tcp` 或 `:::8091->80/tcp`；只保留 `hostPort->containerPort/protocol`。
- 空列表时 `items` 为 `null`，不是 `[]`。
- `GET /containers/list/stats` 返回数组 `[{containerName,cpuPercent,memoryUsage,memoryPercent,…}]`，
  列表按名称合并；CPU/内存统计失败不影响列表渲染。
- `POST /containers/info {name}` 实测含 `name/image/networks[{network,ipv4}]/exposedPorts[{hostIP,hostPort,containerPort,protocol}]/env["K=V"]/volumes/restartPolicy`。
- `volumes` 实测每项形如 `{"type":"bind","sourceDir":"/opt/1panel/www","containerDir":"/www","mode":"rw","shared":"rprivate"}`；无挂载时 `volumes` 为 `null`。客户端按 `sourceDir→source`、`containerDir→target`、`mode→mode` 映射，其余字段忽略。
- `networks[]` 容错：`network`（别名 `name`）为网络名，`ipv4` 为主地址，缺失时依次取 `ipv6`、`ip`；条目本身是字符串时按纯 IP 处理（网络名为空）。

## 4. 日志是 SSE，不是轮询

实测（v2.5.1）：

```
GET /api/v2/containers/search/log
    ?container=<name>        // 或 ?compose=<docker-compose 绝对路径>
    &since=<1h|all|...>&tail=<n>&follow=<true|false>&timestamp=<true|false>&operateNode=
Accept: text/event-stream      ← 必须带，否则返回 {"code":200,"message":"success","data":null}
```

- 响应 `Content-Type: text/event-stream`，每个事件形如 `data: <base64 字符串>`，**内容要 Base64 解码**后才是日志行。
- `follow=true` 时保持连接持续推送；`follow=false` 推完即断。
- **API-Key 模式同样可用**（已实测通过鉴权），不需要会话 Cookie。
- 客户端实现要点：
  1. 用支持自定义请求头的 SSE 客户端（`EventSource` 不能设 header），必须能带 API-Key 三件套或 Cookie。
  2. 每收到一个 `data:` 事件就 base64 解码追加到环形缓冲。
  3. 离开页面/切容器必须 `abort()`，否则连接会一直挂着。
  4. 断线重连要有退避，且 `follow=true` 断线后不能重复拉全量。

## 3. 规则

1. 筛选胶囊 `异常` 的映射由 `domain/status-mapper.md` 决定（上游状态枚举 → `abnormal` 集合），不得在页面里手写判断。
2. 写操作成功/失败后**必须重新拉取该项最新状态**，不能只靠本地乐观更新（AC-04.1）。
3. 请求进行中按钮进入 `Submitting` 态并防重复提交；删除必须走 `useDangerConfirm()`（PRD 4.8）。
4. 删除运行中容器时展示"强制删除"复选框，**默认不勾选**。实测 `dto.ContainerOperation` 只有
   `{taskID?, names, operation}`，**没有 force 字段**；`operation=remove` 对运行中容器也会成功，
   因此该复选框是纯客户端二次确认门槛（未勾选时禁用确认按钮），不要向请求体注入 `force`。
5. 环境变量：`sensitive: true` 的项默认掩码，点击显隐；掩码不得把明文写进 state 之外的地方。
6. 日志：默认 200 行，可选 **100 / 200 / 500 / 1000**（与 PRD §5.2 及 `06` 原型一致）；渲染上限 1000 行并用 FlashList 虚拟化；搜索高亮在本地做，不重新请求。
7. 实时追踪 = `follow=true` 的 SSE 连接；关闭追踪或离开页面必须 `abort()`，否则连接会一直挂着吃流量与内存。
8. 详情「挂载卷」每条必须可读到三项信息：宿主机路径/卷名、容器内路径、读写模式；路径是长 mono 文本，禁止与另一路径挤进双列行（会把值列压没）。「网络」每条必须显示网络名与分配到的 IP 地址；IP 缺失时显示 `—`，不得省略该网络行。

## 4. 错误

容器不存在（已被外部删除）返回业务错误时，UI 提示"该容器已不存在"并从列表移除，不弹通用错误页。
