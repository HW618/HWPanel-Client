import { Pressable, Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Button, Card, StatusChip, textStyle } from '@/core/ui';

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
    <Card padded={false}>
      <View style={{ alignItems: 'center', flexDirection: 'row' }}>
        <Pressable
          accessibilityLabel={app.name}
          accessibilityRole="button"
          onPress={onPress}
          style={{
            alignItems: 'center',
            flex: 1,
            flexDirection: 'row',
            gap: theme.spacing['3'],
            padding: theme.spacing.cardPadding,
          }}
          testID={`app-card-${app.key}`}
        >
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
            {app.installed ? (
              <View style={{ marginTop: theme.spacing['1'] }}>
                <StatusChip label={t('apps.store.installed')} tone="success" />
              </View>
            ) : null}
          </View>
        </Pressable>

        <View
          style={{
            paddingRight: theme.spacing.cardPadding,
            paddingVertical: theme.spacing.cardPadding,
          }}
        >
          <Button
            label={t(app.installed ? 'apps.store.manage' : 'apps.store.install')}
            onPress={onPress}
            testID={`app-card-action-${app.key}`}
            variant={app.installed ? 'secondary' : 'primary'}
          />
        </View>
      </View>
    </Card>
  );
}
