import { Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Card, StatusChip, textStyle } from '@/core/ui';

import type { CatalogApp } from '../api/types';

export interface AppCatalogCardProps {
  app: CatalogApp;
  onPress: () => void;
}

function monogramOf(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || '?';
}

export function AppCatalogCard({ app, onPress }: AppCatalogCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  return (
    <Card accessibilityLabel={app.name} onPress={onPress} testID={`app-card-${app.key}`}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['3'] }}>
        <View
          style={{
            alignItems: 'center',
            backgroundColor: theme.color['brand.soft'],
            borderRadius: theme.radius.md,
            height: theme.spacing['8'],
            justifyContent: 'center',
            width: theme.spacing['8'],
          }}
        >
          <Text
            style={{
              ...textStyle(theme, 'sectionTitle'),
              color: theme.color['brand.primary'],
            }}
          >
            {monogramOf(app.name || app.key)}
          </Text>
        </View>

        <View style={{ flex: 1, gap: theme.spacing['1'] }}>
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
          >
            {app.name || app.key}
          </Text>
          {app.description.length > 0 ? (
            <Text
              numberOfLines={2}
              style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
            >
              {app.description}
            </Text>
          ) : null}
        </View>

        {app.installed ? <StatusChip label={t('apps.store.installed')} tone="success" /> : null}
      </View>
    </Card>
  );
}
