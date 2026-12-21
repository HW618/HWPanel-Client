import Storage from 'expo-sqlite/kv-store';

/**
 * Local log cache (docs/architecture.md §4).
 *
 * The log centre shows the last read page immediately on a cold start and
 * refreshes it in the background. One storage key per server keeps the cache
 * easy to drop when that server is deleted. Entries are bounded by age, count
 * and line count so a busy panel cannot grow the store without limit.
 */

export const LOG_CACHE_TTL_MS = 24 * 60 * 60_000;
const MAX_ENTRIES_PER_KIND = 16;
const MAX_CACHED_LINES = 500;
const CACHE_PREFIX = 'hwpanel.logs.cache.';

/** One SSH login row kept with the formatted lines so the blacklist handoff survives a cold start. */
export interface CachedSshLoginItem {
  address: string;
  area: string;
  authMode: string;
  date: string;
  dateIso: string;
  id: string;
  port: string;
  status: string;
  user: string;
}

/** Plain data needed to render one log centre page (no session, no secrets). */
export interface CachedCenterLogPage {
  cursor: string;
  hasMore: boolean;
  lines: string[];
  system: boolean;
  total: number | null;
  sshItems?: CachedSshLoginItem[];
}

/** The site log tail, structurally matching `features/logs` `SiteLogTailResult`. */
export interface CachedSiteLogPage {
  page: {
    content: string;
    enable: boolean;
    end: boolean;
    path: string;
  };
  pageNumber: number;
  truncated: boolean;
}

interface CacheRecord<T> {
  data: T;
  savedAt: number;
}

interface LogCacheDoc {
  center: Record<string, CacheRecord<CachedCenterLogPage>>;
  site: Record<string, CacheRecord<CachedSiteLogPage>>;
}

/** Stable ids shared with `useLogCenter`; never restate these formats elsewhere. */
export function centerCacheId(source: string, lineCount: number): string {
  return `${source}|${lineCount}`;
}

export function siteCacheId(siteId: number, logType: string, pageSize: number): string {
  return `${siteId}|${logType}|${pageSize}`;
}

function keyFor(serverId: string): string {
  return `${CACHE_PREFIX}${serverId}`;
}

function emptyDoc(): LogCacheDoc {
  return { center: {}, site: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSshLoginItem(value: unknown): value is CachedSshLoginItem {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.address === 'string' &&
    typeof value.area === 'string' &&
    typeof value.authMode === 'string' &&
    typeof value.date === 'string' &&
    typeof value.dateIso === 'string' &&
    typeof value.id === 'string' &&
    typeof value.port === 'string' &&
    typeof value.status === 'string' &&
    typeof value.user === 'string'
  );
}

function isCenterPage(value: unknown): value is CachedCenterLogPage {
  if (!isRecord(value)) {
    return false;
  }
  return (
    Array.isArray(value.lines) &&
    value.lines.every((line) => typeof line === 'string') &&
    typeof value.cursor === 'string' &&
    typeof value.hasMore === 'boolean' &&
    typeof value.system === 'boolean' &&
    (value.total === null || typeof value.total === 'number') &&
    (value.sshItems === undefined ||
      (Array.isArray(value.sshItems) && value.sshItems.every(isSshLoginItem)))
  );
}

function isSitePage(value: unknown): value is CachedSiteLogPage {
  if (!isRecord(value) || !isRecord(value.page)) {
    return false;
  }
  const page = value.page;
  return (
    typeof page.content === 'string' &&
    typeof page.enable === 'boolean' &&
    typeof page.end === 'boolean' &&
    typeof page.path === 'string' &&
    typeof value.pageNumber === 'number' &&
    typeof value.truncated === 'boolean'
  );
}

function parseRecord<T>(
  value: unknown,
  isValid: (data: unknown) => data is T,
): CacheRecord<T> | null {
  if (!isRecord(value) || typeof value.savedAt !== 'number' || !isValid(value.data)) {
    return null;
  }
  return { data: value.data, savedAt: value.savedAt };
}

function parseMap<T>(
  value: unknown,
  isValid: (data: unknown) => data is T,
): Record<string, CacheRecord<T>> {
  if (!isRecord(value)) {
    return {};
  }
  const entries: [string, CacheRecord<T>][] = [];
  for (const [id, record] of Object.entries(value)) {
    const parsed = parseRecord(record, isValid);
    if (parsed != null) {
      entries.push([id, parsed]);
    }
  }
  return Object.fromEntries(entries);
}

function parseDoc(raw: string | null): LogCacheDoc {
  if (raw == null) {
    return emptyDoc();
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value)) {
      return emptyDoc();
    }
    return {
      center: parseMap(value.center, isCenterPage),
      site: parseMap(value.site, isSitePage),
    };
  } catch {
    return emptyDoc();
  }
}

function pruneMap<T>(map: Record<string, CacheRecord<T>>, now: number): void {
  for (const [id, record] of Object.entries(map)) {
    if (now - record.savedAt > LOG_CACHE_TTL_MS) {
      delete map[id];
    }
  }
  const entries = Object.entries(map).sort((left, right) => left[1].savedAt - right[1].savedAt);
  entries.slice(0, Math.max(0, entries.length - MAX_ENTRIES_PER_KIND)).forEach(([id]) => {
    delete map[id];
  });
}

/** Serialise read-modify-write cycles so two sources cannot clobber each other. */
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function readDoc(serverId: string): Promise<LogCacheDoc> {
  try {
    return parseDoc(await Storage.getItem(keyFor(serverId)));
  } catch {
    return emptyDoc();
  }
}

async function writeDoc(serverId: string, doc: LogCacheDoc): Promise<void> {
  await Storage.setItem(keyFor(serverId), JSON.stringify(doc));
}

function freshRecord<T>(map: Record<string, CacheRecord<T>>, id: string): T | null {
  const record = map[id];
  if (record == null || Date.now() - record.savedAt > LOG_CACHE_TTL_MS) {
    return null;
  }
  return record.data;
}

export function readCenterLogCache(
  serverId: string,
  id: string,
): Promise<CachedCenterLogPage | null> {
  return enqueue(async () => freshRecord((await readDoc(serverId)).center, id));
}

export function writeCenterLogCache(
  serverId: string,
  id: string,
  page: CachedCenterLogPage,
): Promise<void> {
  const data: CachedCenterLogPage = {
    ...page,
    lines: page.lines.slice(-MAX_CACHED_LINES),
  };
  return enqueue(async () => {
    try {
      const doc = await readDoc(serverId);
      const now = Date.now();
      doc.center[id] = { data, savedAt: now };
      pruneMap(doc.center, now);
      await writeDoc(serverId, doc);
    } catch {
      // The cache is best-effort; a failed write must not break the log view.
    }
  });
}

export function readSiteLogCache(serverId: string, id: string): Promise<CachedSiteLogPage | null> {
  return enqueue(async () => freshRecord((await readDoc(serverId)).site, id));
}

export function writeSiteLogCache(
  serverId: string,
  id: string,
  page: CachedSiteLogPage,
): Promise<void> {
  return enqueue(async () => {
    try {
      const doc = await readDoc(serverId);
      const now = Date.now();
      doc.site[id] = { data: page, savedAt: now };
      pruneMap(doc.site, now);
      await writeDoc(serverId, doc);
    } catch {
      // The cache is best-effort; a failed write must not break the log view.
    }
  });
}

/**
 * Drop every cached log page for a deleted server. Failures propagate:
 * callers already surface them (delete/edit flows catch and toast), and a
 * silent success would leave the deleted server's lines in storage forever.
 */
export function clearLogCache(serverId: string): Promise<void> {
  return enqueue(() => Storage.removeItem(keyFor(serverId)));
}
