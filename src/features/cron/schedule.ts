/**
 * Schedule-only and content editing for cron tasks (contracts/api/cron.md §3).
 *
 * The panel only exposes a full-object update. These helpers build the body
 * from the exact `load/info` snapshot and verify that nothing else moved.
 */

import type { CronAlertTriggerMode, CronTaskDetail } from './api/types';

export type ScheduleMode = 'hourly' | 'daily' | 'weekly' | 'custom';

export interface ScheduleDraft {
  mode: ScheduleMode;
  /** 0–59, kept as text for the form. */
  minute: string;
  /** 0–23, daily/weekly only. */
  hour: string;
  /** 0–6 (Sunday = 0), weekly only. */
  weekday: string;
  /** Five-field cron, custom only. */
  custom: string;
}

export type ScheduleError =
  | 'invalidMinute'
  | 'invalidHour'
  | 'invalidWeekday'
  | 'invalidSpec'
  | 'emptyName'
  | 'emptyScript'
  | 'invalidUrl'
  | 'invalidTimeout'
  | 'invalidRetry'
  | 'invalidRetain'
  | 'missingField'
  | 'missingContainer'
  | 'unsupportedType'
  | 'multipleTargets'
  | 'invalidAlertCount'
  | 'missingAlertChannel';

export type BuildResult<T> = { ok: true; value: T } | { ok: false; error: ScheduleError };

const FIELD_RE = /^\d+$/;

function intIn(value: string, min: number, max: number): number | null {
  if (!FIELD_RE.test(value.trim())) {
    return null;
  }
  const parsed = Number(value);
  return parsed >= min && parsed <= max ? parsed : null;
}

export function defaultScheduleDraft(): ScheduleDraft {
  return { custom: '', hour: '3', minute: '0', mode: 'daily', weekday: '1' };
}

export interface CronAlertInput {
  enabled: boolean;
  triggerMode: CronAlertTriggerMode;
  channelIds: readonly string[];
  /** 1–30 when enabled; ignored when disabled. */
  count: string;
  /** Client-generated title, e.g. 计划任务-Shell 脚本「nightly」执行告警. */
  title: string;
}

/**
 * Alert fields shared by every cronjob create/update body
 * (`dto.CronjobOperate`: alertCount / alertTitle / alertMethod /
 * alertTriggerMode). Disabled alerts send count 0 and blank title/method, which
 * the panel accepts without requiring a channel.
 */
export function buildCronAlertFields(input: CronAlertInput): BuildResult<Record<string, unknown>> {
  if (!input.enabled) {
    return {
      ok: true,
      value: {
        alertCount: 0,
        alertMethod: '',
        alertTitle: '',
        alertTriggerMode: 'failed',
      },
    };
  }
  const count = intIn(input.count, 1, 30);
  if (count == null) {
    return { ok: false, error: 'invalidAlertCount' };
  }
  const method = input.channelIds
    .map((id) => id.trim())
    .filter((id) => id.length > 0)
    .join(',');
  if (method.length === 0) {
    return { ok: false, error: 'missingAlertChannel' };
  }
  const title = input.title.trim();
  if (title.length === 0) {
    return { ok: false, error: 'missingField' };
  }
  return {
    ok: true,
    value: {
      alertCount: count,
      alertMethod: method,
      alertTitle: title,
      alertTriggerMode: input.triggerMode,
    },
  };
}

/** Legacy panels stored a channel type (`mail`, `webhook`, …) instead of its id. */
const LEGACY_ALERT_METHOD_TYPES: Record<string, string> = {
  bark: 'bark',
  custom: 'custom',
  dingTalk: 'dingTalk',
  email: 'email',
  feiShu: 'feiShu',
  mail: 'email',
  sms: 'sms',
  webhook: 'custom',
  weCom: 'weCom',
};

/**
 * Normalise `load/info.alertMethod` into config ids so existing alerts show as
 * checked in the channel checklist.
 */
export function normalizeAlertMethodIds(
  methods: readonly string[],
  channels: readonly { id: number; type: string }[],
): string[] {
  const ids: string[] = [];
  for (const raw of methods) {
    const method = raw.trim();
    if (method.length === 0) {
      continue;
    }
    if (/^\d+$/.test(method)) {
      if (channels.some((channel) => String(channel.id) === method)) {
        ids.push(method);
      }
      continue;
    }
    const type = LEGACY_ALERT_METHOD_TYPES[method];
    const match = channels.find((channel) => channel.type === type);
    if (match != null) {
      ids.push(String(match.id));
    }
  }
  return Array.from(new Set(ids));
}

/** Recognise the shapes the editor can round-trip; everything else is custom. */
export function parseSchedule(spec: string): ScheduleDraft {
  const trimmed = spec.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length === 5) {
    const [minuteField, hourField, dayField, monthField, weekdayField] = parts as [
      string,
      string,
      string,
      string,
      string,
    ];
    if (monthField === '*' && FIELD_RE.test(minuteField ?? '')) {
      if (hourField === '*' && dayField === '*' && weekdayField === '*') {
        return { ...defaultScheduleDraft(), minute: minuteField!, mode: 'hourly' };
      }
      if (FIELD_RE.test(hourField ?? '') && dayField === '*' && weekdayField === '*') {
        return {
          ...defaultScheduleDraft(),
          hour: hourField!,
          minute: minuteField!,
          mode: 'daily',
        };
      }
      if (FIELD_RE.test(hourField ?? '') && dayField === '*' && FIELD_RE.test(weekdayField ?? '')) {
        return {
          ...defaultScheduleDraft(),
          hour: hourField!,
          minute: minuteField!,
          mode: 'weekly',
          weekday: weekdayField!,
        };
      }
    }
  }
  return { ...defaultScheduleDraft(), custom: trimmed, mode: 'custom' };
}

/** Basic five-field / @every validation; the panel remains the final authority. */
export function isValidSpec(spec: string): boolean {
  const trimmed = spec.trim();
  if (/^@every \d+[ms]$/.test(trimmed)) {
    return true;
  }
  const parts = trimmed.split(/\s+/);
  if (parts.length !== 5) {
    return false;
  }
  return parts.every((part) => /^[\d*/,\-]+$/.test(part));
}

export function buildScheduleSpec(draft: ScheduleDraft): BuildResult<string> {
  if (draft.mode === 'custom') {
    const spec = draft.custom.trim();
    return spec.length > 0 && isValidSpec(spec)
      ? { ok: true, value: spec }
      : { ok: false, error: 'invalidSpec' };
  }

  const minute = intIn(draft.minute, 0, 59);
  if (minute == null) {
    return { ok: false, error: 'invalidMinute' };
  }
  if (draft.mode === 'hourly') {
    return { ok: true, value: `${minute} * * * *` };
  }

  const hour = intIn(draft.hour, 0, 23);
  if (hour == null) {
    return { ok: false, error: 'invalidHour' };
  }
  if (draft.mode === 'daily') {
    return { ok: true, value: `${minute} ${hour} * * *` };
  }

  const weekday = intIn(draft.weekday, 0, 6);
  if (weekday == null) {
    return { ok: false, error: 'invalidWeekday' };
  }
  return { ok: true, value: `${minute} ${hour} * * ${weekday}` };
}

/**
 * Types whose content we know how to preserve. Unknown types are still
 * schedule-editable because the whole snapshot is replayed.
 */
function hasRequiredContent(detail: CronTaskDetail): boolean {
  const raw = detail.raw;
  if (typeof raw.name !== 'string' || raw.name.trim().length === 0) {
    return false;
  }
  if (typeof raw.type !== 'string' || raw.type.trim().length === 0) {
    return false;
  }
  switch (detail.type) {
    case 'shell':
      return detail.script.trim().length > 0 || Number(raw.scriptID ?? 0) > 0;
    case 'website':
    case 'database':
      return detail.downloadAccountID > 0;
    case 'directory':
      return detail.sourceDir.trim().length > 0 && detail.downloadAccountID > 0;
    case 'curl':
      return detail.url.trim().length > 0 && detail.urlItems.length > 0;
    default:
      return true;
  }
}

export function buildScheduleOnlyUpdate(
  detail: CronTaskDetail,
  spec: string,
): BuildResult<Record<string, unknown>> {
  if (!hasRequiredContent(detail)) {
    return { ok: false, error: 'missingField' };
  }
  if (!isValidSpec(spec)) {
    return { ok: false, error: 'invalidSpec' };
  }
  return { ok: true, value: { ...detail.raw, spec } };
}

function stable(value: unknown): string {
  return JSON.stringify(value ?? null);
}

/** Field names whose value differs (shallow, JSON-level). */
export function changedFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  ignore: readonly string[] = [],
): string[] {
  const ignored = new Set(ignore);
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys]
    .filter((key) => !ignored.has(key) && stable(before[key]) !== stable(after[key]))
    .sort();
}

export function validateUrl(value: string): boolean {
  return /^https?:\/\/\S+$/i.test(value.trim());
}

export interface UrlItemInput {
  header: string;
  url: string;
}

export interface UrlContentInput {
  items: UrlItemInput[];
  name: string;
  timeout: string;
  retryTimes: string;
}

function urlPatch(
  _detail: CronTaskDetail,
  input: UrlContentInput,
): BuildResult<Record<string, unknown>> {
  if (input.name.trim().length === 0) {
    return { ok: false, error: 'emptyName' };
  }
  // A blank row added by the user is ignored; any non-blank row must be a URL.
  const items = input.items
    .map((item) => ({ header: item.header.trim(), url: item.url.trim() }))
    .filter((item) => item.url.length > 0 || item.header.length > 0);
  if (items.length === 0 || items.some((item) => !validateUrl(item.url))) {
    return { ok: false, error: 'invalidUrl' };
  }
  const timeout = intIn(input.timeout, 1, 86_400);
  if (timeout == null) {
    return { ok: false, error: 'invalidTimeout' };
  }
  const retryTimes = intIn(input.retryTimes, 0, 100);
  if (retryTimes == null) {
    return { ok: false, error: 'invalidRetry' };
  }
  return {
    ok: true,
    value: {
      name: input.name.trim(),
      retryTimes,
      timeout,
      url: items.map((item) => item.url).join(','),
      urlItems: items,
    },
  };
}

export function buildUrlContentUpdate(
  detail: CronTaskDetail,
  input: UrlContentInput,
): BuildResult<Record<string, unknown>> {
  if (detail.type !== 'curl') {
    return { ok: false, error: 'unsupportedType' };
  }
  const patch = urlPatch(detail, input);
  if (!patch.ok) {
    return patch;
  }
  return { ok: true, value: { ...detail.raw, ...patch.value } };
}

export function buildUrlCreateBody(
  input: UrlContentInput,
  spec: string,
): BuildResult<Record<string, unknown>> {
  if (!isValidSpec(spec)) {
    return { ok: false, error: 'invalidSpec' };
  }
  const detail: CronTaskDetail = {
    alertCount: 0,
    alertMethod: '',
    alertTitle: '',
    alertTriggerMode: 'failed',
    command: '',
    containerName: '',
    dbName: '',
    dbType: '',
    downloadAccountID: 0,
    executor: '',
    id: 0,
    name: '',
    raw: {},
    retainCopies: 1,
    retryTimes: 0,
    scopes: [],
    script: '',
    scriptMode: '',
    sourceAccountIDs: '',
    sourceDir: '',
    spec,
    timeout: 0,
    type: 'curl',
    url: '',
    urlItems: [{ header: '', url: '' }],
    user: '',
    website: '',
  };
  const patch = urlPatch(detail, input);
  if (!patch.ok) {
    return patch;
  }
  return {
    ok: true,
    value: {
      executor: 'local',
      ignoreErr: false,
      type: 'curl',
      retainCopies: 1,
      spec,
      ...patch.value,
    },
  };
}

export interface WebsiteContentInput {
  name: string;
  website: string;
  accountId: string;
  retainCopies: string;
}

function websitePatch(input: WebsiteContentInput): BuildResult<Record<string, unknown>> {
  if (input.name.trim().length === 0) {
    return { ok: false, error: 'emptyName' };
  }
  if (input.website.trim().length === 0) {
    return { ok: false, error: 'missingField' };
  }
  const accountId = intIn(input.accountId, 1, Number.MAX_SAFE_INTEGER);
  if (accountId == null) {
    return { ok: false, error: 'missingField' };
  }
  const retainCopies = intIn(input.retainCopies, 1, 1000);
  if (retainCopies == null) {
    return { ok: false, error: 'invalidRetain' };
  }
  return {
    ok: true,
    value: {
      downloadAccountID: accountId,
      name: input.name.trim(),
      retainCopies,
      sourceAccountIDs: String(accountId),
      website: input.website.trim(),
    },
  };
}

export function buildWebsiteContentUpdate(
  detail: CronTaskDetail,
  input: WebsiteContentInput,
): BuildResult<Record<string, unknown>> {
  if (detail.type !== 'website') {
    return { ok: false, error: 'unsupportedType' };
  }
  if (detail.sourceAccountIDs.includes(',')) {
    return { ok: false, error: 'multipleTargets' };
  }
  const patch = websitePatch(input);
  if (!patch.ok) {
    return patch;
  }
  return { ok: true, value: { ...detail.raw, ...patch.value } };
}

export function buildWebsiteCreateBody(
  input: WebsiteContentInput,
  spec: string,
): BuildResult<Record<string, unknown>> {
  if (!isValidSpec(spec)) {
    return { ok: false, error: 'invalidSpec' };
  }
  const patch = websitePatch(input);
  if (!patch.ok) {
    return patch;
  }
  return {
    ok: true,
    value: {
      executor: 'local',
      ignoreErr: false,
      spec,
      timeout: 3600,
      type: 'website',
      ...patch.value,
    },
  };
}

export function canEditContent(type: string): boolean {
  return type === 'curl' || type === 'website' || type === 'shell' || type === 'cleanLog';
}

export interface ShellContentInput {
  name: string;
  inContainer: boolean;
  executor: string;
  command: string;
  containerName: string;
  user: string;
  script: string;
  timeout: string;
  retryTimes: string;
}

function shellPatch(input: ShellContentInput): BuildResult<Record<string, unknown>> {
  if (input.name.trim().length === 0) {
    return { ok: false, error: 'emptyName' };
  }
  if (input.script.trim().length === 0) {
    return { ok: false, error: 'emptyScript' };
  }
  const timeout = intIn(input.timeout, 1, 86_400);
  if (timeout == null) {
    return { ok: false, error: 'invalidTimeout' };
  }
  const retryTimes = intIn(input.retryTimes, 0, 100);
  if (retryTimes == null) {
    return { ok: false, error: 'invalidRetry' };
  }

  const containerName = input.inContainer ? input.containerName.trim() : '';
  const command = input.inContainer ? input.command.trim() : '';
  if (input.inContainer && (containerName.length === 0 || command.length === 0)) {
    return { ok: false, error: 'missingContainer' };
  }
  const executor = input.inContainer ? '' : input.executor.trim();
  if (!input.inContainer && executor.length === 0) {
    return { ok: false, error: 'missingField' };
  }

  return {
    ok: true,
    value: {
      command,
      containerName,
      executor,
      name: input.name.trim(),
      retryTimes,
      script: input.script,
      scriptMode: 'input',
      timeout,
      user: input.user.trim(),
    },
  };
}

export function buildShellContentUpdate(
  detail: CronTaskDetail,
  input: ShellContentInput,
): BuildResult<Record<string, unknown>> {
  if (detail.type !== 'shell' || (detail.scriptMode !== '' && detail.scriptMode !== 'input')) {
    return { ok: false, error: 'unsupportedType' };
  }
  const patch = shellPatch(input);
  if (!patch.ok) {
    return patch;
  }
  return { ok: true, value: { ...detail.raw, ...patch.value } };
}

export function buildShellCreateBody(
  input: ShellContentInput,
  spec: string,
): BuildResult<Record<string, unknown>> {
  if (!isValidSpec(spec)) {
    return { ok: false, error: 'invalidSpec' };
  }
  const patch = shellPatch(input);
  if (!patch.ok) {
    return patch;
  }
  return {
    ok: true,
    value: {
      alertCount: 0,
      ignoreErr: false,
      retainCopies: 1,
      spec,
      type: 'shell',
      ...patch.value,
    },
  };
}

export interface CleanLogContentInput {
  name: string;
}

/** The panel only offers one cleanup scope: website logs. */
export const CLEAN_LOG_SCOPES = ['website'] as const;

function cleanLogPatch(input: CleanLogContentInput): BuildResult<Record<string, unknown>> {
  if (input.name.trim().length === 0) {
    return { ok: false, error: 'emptyName' };
  }
  return {
    ok: true,
    value: { name: input.name.trim(), scopes: [...CLEAN_LOG_SCOPES] },
  };
}

export function buildCleanLogContentUpdate(
  detail: CronTaskDetail,
  input: CleanLogContentInput,
): BuildResult<Record<string, unknown>> {
  if (detail.type !== 'cleanLog') {
    return { ok: false, error: 'unsupportedType' };
  }
  const patch = cleanLogPatch(input);
  if (!patch.ok) {
    return patch;
  }
  return { ok: true, value: { ...detail.raw, ...patch.value } };
}

export function buildCleanLogCreateBody(
  input: CleanLogContentInput,
  spec: string,
): BuildResult<Record<string, unknown>> {
  if (!isValidSpec(spec)) {
    return { ok: false, error: 'invalidSpec' };
  }
  const patch = cleanLogPatch(input);
  if (!patch.ok) {
    return patch;
  }
  return {
    ok: true,
    value: {
      alertCount: 0,
      ignoreErr: false,
      retainCopies: 1,
      spec,
      timeout: 3600,
      retryTimes: 0,
      type: 'cleanLog',
      ...patch.value,
    },
  };
}
