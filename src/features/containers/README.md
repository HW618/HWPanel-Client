# Containers feature (T08 + T09)

The optional containers feature page owns both container and Compose list rows. Compose detail edits YAML,
runs lifecycle actions and embeds the compose log stream.

## Routes

- `app/(tabs)/containers/index.tsx` → `ContainersScreen` (容器 / 编排 segmented list)
- `app/(tabs)/containers/[kind]/[id].tsx`
  - `kind=container` → `ContainerDetailScreen` (概览 / 运行日志)
  - `kind=compose` → `ComposeDetailScreen` (服务 / YAML 配置 / 运行日志)
  - `id` is the container or compose project **name** (APIs key on name)

## Layers

- `api/containers.ts` — search + stats merge, status counts, info, operate, SSE logs
- `api/compose.ts` — compose search, YAML read/save, operate, SSE logs
- `api/parse.ts` — port parsing, container list/detail mapping, env sensitivity flags
- `compose/validate.ts` — compose YAML gate (empty / tab / syntax / services, line numbers)
- `hooks/useContainers.ts` — list/status/compose polling gate (5s, foreground + focused)
- `hooks/useContainerDetail.ts` — detail + operate with mandatory refetch after writes
- `hooks/useComposeDetail.ts` — compose row resolved from the list endpoint
- `hooks/useContainerLogs.ts`, `hooks/useComposeLogs.ts` — SSE streams, abort on leave
- `logBuffer.ts` — 1000-line ring buffer for both log views

## Verified with 1Panel v2.5.1

- `POST /containers/search` requires `state` (`"all"` for the full list) and returns
  `containerID/imageName/createTime/ports[host->container/proto]`.
- `POST /containers/operate` wire operations are `start|stop|restart|remove`;
  there is **no force field** — the “强制删除” checkbox only gates the confirm button.
- Logs: `GET /containers/search/log?container=<name>` (or `compose=<yaml path>`)
  with `Accept: text/event-stream`; each event is base64 and the client decodes it.
- Compose YAML is **not** returned by `compose/env` (that endpoint only reads `.env`);
  use `POST /files/content {path}` → `data.content`.
- `POST /containers/compose/update` and `/operate` accept
  `{name,path,detailPath,content,env,forcePull}` / `{name,path,operation,withFile}`;
  saving is a 10-minute-timeout request.

## YAML submission rules

Errors (empty, parser syntax error, missing top-level `services`) disable both save
buttons and mark the offending line. Tab indentation is surfaced as a warning; in
practice the YAML parser also reports it as a syntax error, which blocks submission.
Leaving with unsaved edits or switching files prompts a discard confirmation.

## Scope guard

No create/exec/terminal/file actions. The list exposes only start/stop, restart,
logs and delete (with strong confirm); compose exposes start/stop/restart/rebuild/
delete plus YAML save.
