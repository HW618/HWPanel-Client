import { Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { appStatus } from '@/core/status';
import { useAppTheme } from '@/core/theme';
import { Card, StatusChip, textStyle } from '@/core/ui';

import type { InstalledApp } from '../api/types';

export interface InstalledAppCardProps {
  app: InstalledApp;
  onPress: () => void;
}

export function InstalledAppCard({ app, onPress }: InstalledAppCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const status = appStatus(app.status, app.canUpdate);

  return (
    <Card accessibilityLabel={app.name} onPress={onPress} testID={`installed-card-${app.id}`}>
      <View style={{ gap: theme.spacing['2'] }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
          <Text
            numberOfLines={1}
            style={{
              ...textStyle(theme, 'cardTitle'),
              color: theme.color['text.primary'],
              flex: 1,
            }}
          >
            {app.name}
          </Text>
          <StatusChip
            label={t(`status.app.${status.labelKey}`)}
            testID={`installed-status-${app.id}`}
            tone={status.tone}
          />
        </View>

        <Text
          numberOfLines={1}
          style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
        >
          {app.appName || app.appKey} · {t('apps.installed.version', { version: app.version })}
        </Text>

        {app.httpPort > 0 ? (
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}>
            {t('apps.installed.port', { port: app.httpPort })}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}
