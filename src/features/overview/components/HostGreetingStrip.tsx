import type { TFunction } from 'i18next';
import { Text, View } from 'react-native';

import { uptimeParts } from '@/core/format';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { textStyle } from '@/core/ui/style';

export interface HostGreetingStripProps {
  hostname: string;
  os: string;
  uptimeSeconds?: number;
  panelVersion?: string;
}

export function HostGreetingStrip({
  hostname,
  os,
  uptimeSeconds,
  panelVersion,
}: HostGreetingStripProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  const subtitle = [
    os.length > 0 ? os : undefined,
    uptimeSeconds != null
      ? t('overview.host.uptime', { duration: describeUptime(t, uptimeSeconds) })
      : undefined,
    panelVersion != null ? t('overview.host.version', { version: panelVersion }) : undefined,
  ].filter(Boolean);

  return (
    <View style={{ gap: theme.spacing['1'] }}>
      <Text
        numberOfLines={1}
        style={{ ...textStyle(theme, 'pageTitle'), color: theme.color['text.primary'] }}
      >
        {hostname}
      </Text>
      <Text
        numberOfLines={2}
        style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
      >
        {subtitle.join(' · ')}
      </Text>
    </View>
  );
}

export function describeUptime(t: TFunction, seconds: number): string {
  const { days, hours, minutes } = uptimeParts(seconds);
  if (days > 0) {
    return t('overview.uptime.days', { days, hours });
  }
  if (hours > 0) {
    return t('overview.uptime.hours', { hours, minutes });
  }
  if (minutes > 0) {
    return t('overview.uptime.minutes', { minutes });
  }
  return t('overview.uptime.lessThanMinute');
}
