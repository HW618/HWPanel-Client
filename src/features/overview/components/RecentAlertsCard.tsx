import { Pressable, Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { containerFilterOf } from '@/core/status';
import { useAppTheme } from '@/core/theme';
import { Card, StatusChip, StatusDot, textStyle, type Tone } from '@/core/ui';
import type { ContainerSummary } from '@/features/containers/api/types';
import type { WebsiteSummary } from '@/features/websites/api/types';

export interface CronAlert {
  taskName: string;
  time: string;
  message: string;
  onPress: () => void;
}

interface RecentAlertsCardProps {
  containers: readonly ContainerSummary[];
  cronAlert?: CronAlert | null;
  onOpenContainers: () => void;
  onOpenWebsites: () => void;
  websites: readonly WebsiteSummary[];
}

export function RecentAlertsCard({
  containers,
  cronAlert = null,
  onOpenContainers,
  onOpenWebsites,
  websites,
}: RecentAlertsCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const sslAlerts = websites
    .filter((site) => site.sslDaysLeft != null && site.sslDaysLeft > 0 && site.sslDaysLeft <= 30)
    .slice(0, 3);
  const containerAlerts = containers
    .filter((container) => containerFilterOf(container.state) === 'abnormal')
    .slice(0, 3);
  const total = sslAlerts.length + containerAlerts.length + (cronAlert == null ? 0 : 1);

  return (
    <Card testID="overview-alerts">
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing['2'],
          justifyContent: 'space-between',
        }}
      >
        <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
          {t('overview.alerts.title')}
        </Text>
        {total > 0 ? <StatusChip label={String(total)} tone="warning" /> : null}
      </View>

      {total === 0 ? (
        <Text
          style={{
            ...textStyle(theme, 'caption'),
            color: theme.color['text.muted'],
            marginTop: theme.spacing['3'],
          }}
        >
          {t('overview.alerts.empty')}
        </Text>
      ) : null}

      {sslAlerts.map((site) => (
        <AlertRow
          key={`website-${site.id}`}
          description={site.primaryDomain}
          onPress={onOpenWebsites}
          source={t('overview.alerts.websiteSource')}
          title={t('overview.alerts.sslWarning', {
            days: site.sslDaysLeft ?? 0,
            domain: site.primaryDomain,
          })}
          tone="warning"
        />
      ))}

      {cronAlert != null ? (
        <AlertRow
          description={`${cronAlert.time} · ${
            cronAlert.message.length > 0 ? cronAlert.message : t('cron.failure.unknown')
          }`}
          onPress={cronAlert.onPress}
          source={t('overview.alerts.taskSource')}
          title={t('overview.alerts.taskFailed', { name: cronAlert.taskName })}
          tone="danger"
        />
      ) : null}

      {containerAlerts.map((container) => (
        <AlertRow
          key={`container-${container.id}`}
          description={container.image}
          onPress={onOpenContainers}
          source={t('overview.alerts.containerSource')}
          title={t('overview.alerts.containerAbnormal', { name: container.name })}
          tone="danger"
        />
      ))}
    </Card>
  );
}

interface AlertRowProps {
  title: string;
  description: string;
  source: string;
  tone: Tone;
  onPress: () => void;
}

function AlertRow({ title, description, source, tone, onPress }: AlertRowProps) {
  const theme = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        borderTopColor: theme.color['border.hairline'],
        borderTopWidth: theme.borderWidth.hairline,
        flexDirection: 'row',
        gap: theme.spacing['2'],
        marginTop: theme.spacing['3'],
        paddingTop: theme.spacing['3'],
        opacity: pressed ? theme.opacity : 1,
      })}
    >
      <StatusDot tone={tone} />
      <View style={{ flex: 1, gap: theme.spacing['1'] }}>
        <Text
          numberOfLines={2}
          style={{ ...textStyle(theme, 'body'), color: theme.color['text.primary'] }}
        >
          {title}
        </Text>
        <Text
          numberOfLines={1}
          style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}
        >
          {`${source} · ${description}`}
        </Text>
      </View>
    </Pressable>
  );
}
