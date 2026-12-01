import { humanizeCron, type CronTranslate } from '@/core/cron/humanize';

const TYPE_KEYS: Record<string, string> = {
  app: 'cron.types.app',
  clean: 'cron.types.clean',
  cleanLog: 'cron.types.cleanLog',
  curl: 'cron.types.curl',
  cutWebsiteLog: 'cron.types.cutWebsiteLog',
  database: 'cron.types.database',
  directory: 'cron.types.directory',
  log: 'cron.types.log',
  ntp: 'cron.types.ntp',
  shell: 'cron.types.shell',
  snapshot: 'cron.types.snapshot',
  syncIpGroup: 'cron.types.syncIpGroup',
  website: 'cron.types.website',
  websiteStartStop: 'cron.types.websiteStartStop',
};

export function cronTypeLabel(type: string, t: CronTranslate): string {
  const key = TYPE_KEYS[type];
  return key == null ? type : t(key);
}

export function formatCronDuration(ms: number, t: CronTranslate): string {
  if (ms < 1000) {
    return t('cron.time.lessThanSecond');
  }
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) {
    return t('cron.time.seconds', { count: seconds });
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return t('cron.time.minutesSeconds', { minutes, seconds: seconds % 60 });
  }
  const hours = Math.floor(minutes / 60);
  return t('cron.time.hoursMinutes', { hours, minutes: minutes % 60 });
}

/** Specs may join several crons with `&&`; describe each segment. */
export function scheduleText(spec: string, t: CronTranslate): string {
  return spec
    .split('&&')
    .map((segment) => humanizeCron(segment.trim(), t))
    .join(' · ');
}
