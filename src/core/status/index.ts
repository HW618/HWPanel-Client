import type { Tone } from '@/core/ui';

/**
 * Upstream state → tone + label key (contracts/domain/status-mapper.md §2).
 * Pages must never branch on raw upstream states; they render `labelKey` via
 * i18n and pass `tone` to `StatusChip`.
 */

export type ContainerStatusLabel = 'running' | 'restarting' | 'stopped' | 'abnormal';
export type ComposeStatusLabel = 'running' | 'partial' | 'stopped';
export type AppStatusLabel = 'running' | 'stopped' | 'upgradable';
export type CronStatusLabel = 'enabled' | 'disabled' | 'running';
export type CronRunStatusLabel = 'success' | 'failed' | 'running' | 'unexecuted' | 'never';
export type WebsiteStatusLabel = 'running' | 'stopped';
export type SslLabel = 'none' | 'expired' | 'days';

export interface StatusMapping<Label extends string> {
  tone: Tone;
  labelKey: Label;
}

const CONTAINER_TONES: Record<ContainerStatusLabel, Tone> = {
  abnormal: 'danger',
  restarting: 'warning',
  running: 'success',
  stopped: 'neutral',
};

const COMPOSE_TONES: Record<ComposeStatusLabel, Tone> = {
  partial: 'warning',
  running: 'success',
  stopped: 'neutral',
};

const CRON_TONES: Record<CronStatusLabel, Tone> = {
  disabled: 'neutral',
  enabled: 'success',
  running: 'warning',
};

const CRON_RUN_TONES: Record<CronRunStatusLabel, Tone> = {
  failed: 'danger',
  never: 'neutral',
  running: 'warning',
  success: 'success',
  unexecuted: 'warning',
};

export function containerStatus(state: string): StatusMapping<ContainerStatusLabel> {
  const label: ContainerStatusLabel =
    state === 'running'
      ? 'running'
      : state === 'restarting'
        ? 'restarting'
        : ['exited', 'stopped', 'created', 'paused'].includes(state)
          ? 'stopped'
          : 'abnormal';
  return { labelKey: label, tone: CONTAINER_TONES[label] };
}

export function containerFilterOf(state: string): 'running' | 'stopped' | 'abnormal' {
  return containerStatus(state).labelKey === 'running'
    ? 'running'
    : containerStatus(state).labelKey === 'stopped'
      ? 'stopped'
      : 'abnormal';
}

/** `runningCount === containerCount` is the only running definition (contract §2). */
export function composeStatus(running: number, total: number): StatusMapping<ComposeStatusLabel> {
  const label: ComposeStatusLabel =
    total > 0 && running >= total ? 'running' : running > 0 ? 'partial' : 'stopped';
  return { labelKey: label, tone: COMPOSE_TONES[label] };
}

export function appStatus(status: string, upgradable = false): StatusMapping<AppStatusLabel> {
  if (upgradable) {
    return { labelKey: 'upgradable', tone: 'brand' };
  }
  const label: AppStatusLabel = status.toLowerCase() === 'running' ? 'running' : 'stopped';
  return { labelKey: label, tone: label === 'running' ? 'success' : 'neutral' };
}

export function cronStatus(status: string): StatusMapping<CronStatusLabel> {
  const label: CronStatusLabel =
    status === 'Enable' || status === 'enabled'
      ? 'enabled'
      : status === 'Running' || status === 'running'
        ? 'running'
        : 'disabled';
  return { labelKey: label, tone: CRON_TONES[label] };
}

export function cronRunStatus(status: string): StatusMapping<CronRunStatusLabel> {
  const normalized = status.toLowerCase();
  const label: CronRunStatusLabel =
    normalized === 'success'
      ? 'success'
      : normalized === 'failed' || normalized === 'error'
        ? 'failed'
        : normalized === 'running' || normalized === 'waiting'
          ? 'running'
          : normalized === 'unexecuted'
            ? 'unexecuted'
            : 'never';
  return { labelKey: label, tone: CRON_RUN_TONES[label] };
}

export function websiteStatus(status: string): StatusMapping<WebsiteStatusLabel> {
  const label: WebsiteStatusLabel = status.toLowerCase() === 'running' ? 'running' : 'stopped';
  return { labelKey: label, tone: label === 'running' ? 'success' : 'neutral' };
}

export function sslStatus(daysLeft: number | null): StatusMapping<SslLabel> {
  if (daysLeft == null) {
    return { labelKey: 'none', tone: 'neutral' };
  }
  if (daysLeft <= 0) {
    return { labelKey: 'expired', tone: 'danger' };
  }
  return { labelKey: 'days', tone: daysLeft <= 30 ? 'warning' : 'success' };
}
