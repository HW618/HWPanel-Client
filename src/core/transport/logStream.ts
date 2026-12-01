/**
 * SSE log streaming runs through the native `hwp-transport` module so it
 * reuses per-connection auth headers and `host:port`-scoped TLS policy on both
 * iOS and Android without touching global `fetch` or `EventSource`.
 */
export {
  decodeBase64Utf8,
  decodeLogData,
  isEventStreamContentType,
  openLogStream,
  readLogStream,
  SseParser,
} from '../../../modules/hwp-transport/src/sse';
export type {
  LogStreamOptions,
  NativeEventStreamClient,
  OpenLogStreamOptions,
  SseMessage,
} from '../../../modules/hwp-transport/src/sse';
