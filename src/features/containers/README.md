# Containers feature (T08)

Tab 2 owns both container and Compose list rows; Compose YAML editing/actions
land in T09.

## Routes

- `app/(tabs)/containers/index.tsx` → `ContainersScreen` (容器 / 编排 segmented list)
- `app/(tabs)/containers/[kind]/[id].tsx`
  - `kind=container` → `ContainerDetailScreen` (概览 / 运行日志)
  - `kind=compose` → `ComposeDetailScreen` (read-only summary for now)
  - `id` is the container **name** (log/info APIs key on name, not containerID)

## Layers

- `api/containers.ts` — search + stats merge, status counts, info, operate, SSE logs
- `api/compose.ts` — compose search + `parseComposeItems`
- `api/parse.ts` — port parsing, container list/detail mapping, env sensitivity flags
- `hooks/useContainers.ts` — list/status/compose polling gate (5s, foreground + focused)
- `hooks/useContainerDetail.ts` — detail + operate with mandatory refetch after writes
- `hooks/useContainerLogs.ts` — SSE log stream, aborts on leave, tail/follow reopens
- `logBuffer.ts` — 1000-line ring buffer for the log view

## Verified with 1Panel v2.5.1

- `POST /containers/search` requires `state` (`"all"` for the full list) and returns
  `containerID/imageName/createTime/ports[host->container/proto]`.
- `POST /containers/operate` wire operations are `start|stop|restart|remove`;
  there is **no force field** — the “强制删除” checkbox only gates the confirm button.
- Logs: `GET /containers/search/log?container=<name>&since=all&tail=N&follow=…`
  with `Accept: text/event-stream`; each event is base64 and the client decodes it.

## Scope guard

No create/update/exec/terminal/file actions. The list exposes only start/stop,
restart, logs and delete (with strong confirm).
