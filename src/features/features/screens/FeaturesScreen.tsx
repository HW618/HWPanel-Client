import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { FEATURE_CATALOG, type FeatureCatalogItem } from '@/core/navigation/featureCatalog';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Button, Card, FeatureRow, IconButton, TabIcon, textStyle } from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';

function paramOf(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function FeaturesScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const serverId = useActiveServerId(paramOf(params.serverId));

  const open = (item: FeatureCatalogItem) => {
    switch (item.id) {
      case 'website':
        router.navigate({ pathname: '/(tabs)/website', params: { serverId } });
        return;
      case 'tasks':
        router.navigate({ pathname: '/(tabs)/tasks', params: { serverId } });
        return;
      case 'logs':
        router.navigate({ pathname: '/(tabs)/logs', params: { serverId } });
        return;
      case 'containers':
        router.navigate({ pathname: '/(tabs)/containers', params: { serverId } });
        return;
      case 'apps':
        router.navigate({ pathname: '/(tabs)/apps', params: { serverId } });
        return;
      case 'toolbox':
        router.push({ pathname: '/toolbox', params: { serverId } });
        return;
      case 'diskClean':
        router.push({ pathname: '/toolbox/disk-clean', params: { serverId } });
        return;
      case 'ssh':
        router.push({ pathname: '/toolbox/ssh', params: { serverId } });
        return;
      case 'fail2ban':
        router.push({ pathname: '/toolbox/fail2ban', params: { serverId } });
        return;
      case 'ai':
        router.push({ pathname: '/ai', params: { serverId } });
        return;
    }
  };

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + theme.spacing['8'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="features-scroll"
      >
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['2'],
            minHeight: layoutConfig.touchTargetMin,
          }}
        >
          <IconButton
            accessibilityLabel={t('features.back')}
            icon={
              <ChevronLeftIcon
                color={theme.color['text.primary']}
                size={theme.iconSize.lg}
                strokeWidth={theme.borderWidth.iconStroke}
              />
            }
            onPress={() => router.back()}
            testID="features-back"
          />
          <Text style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}>
            {t('features.title')}
          </Text>
        </View>

        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {t('features.subtitle')}
        </Text>

        {FEATURE_CATALOG.map((section) => (
          <Card key={section.id} padded={false} testID={`features-section-${section.id}`}>
            <Text
              style={{
                ...textStyle(theme, 'sectionTitle'),
                color: theme.color['text.primary'],
                paddingHorizontal: theme.spacing.cardPadding,
                paddingTop: theme.spacing['3'],
              }}
            >
              {t(section.titleKey)}
            </Text>
            <View style={{ paddingHorizontal: theme.spacing.cardPadding }}>
              {section.items.map((item, index) => (
                <View
                  key={item.id}
                  style={{
                    borderTopColor: theme.color['border.hairline'],
                    borderTopWidth: index === 0 ? 0 : theme.borderWidth.hairline,
                  }}
                >
                  <FeatureRow
                    description={t(item.descriptionKey)}
                    icon={
                      <TabIcon
                        color={theme.color['brand.primary']}
                        name={item.icon}
                        size={theme.iconSize.lg}
                      />
                    }
                    onPress={() => open(item)}
                    testID={`feature-${item.id}`}
                    title={t(item.titleKey)}
                  />
                </View>
              ))}
            </View>
            <View style={{ height: theme.spacing['2'] }} />
          </Card>
        ))}

        <Button
          fullWidth
          label={t('features.backToOverview')}
          onPress={() => router.navigate({ pathname: '/(tabs)/overview', params: { serverId } })}
          testID="features-overview"
          variant="secondary"
        />
      </ScrollView>
    </View>
  );
}
