import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Card, FeaturePageHeader, TabIcon, textStyle } from '@/core/ui';

function paramOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

export function ToolboxScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const serverId = paramOf(params.serverId);
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const entries = [
    {
      description: t('toolbox.entries.cleanDescription'),
      label: t('toolbox.entries.clean'),
      path: '/(tabs)/toolbox/clean' as const,
      testID: 'toolbox-open-clean',
    },
    {
      description: t('toolbox.entries.sshDescription'),
      label: t('toolbox.entries.ssh'),
      path: '/(tabs)/toolbox/ssh' as const,
      testID: 'toolbox-open-ssh',
    },
    {
      description: t('toolbox.entries.fail2banDescription'),
      label: t('toolbox.entries.fail2ban'),
      path: '/(tabs)/toolbox/fail2ban' as const,
      testID: 'toolbox-open-fail2ban',
    },
  ];

  return (
    <ScrollView
      contentContainerStyle={{
        gap: theme.spacing.cardGap,
        paddingBottom: insets.bottom + layoutConfig.tabBarHeight + theme.spacing['4'],
        paddingHorizontal: theme.spacing.pageHorizontal,
        paddingTop: insets.top + theme.spacing['3'],
      }}
      style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}
      testID="toolbox-scroll"
    >
      <FeaturePageHeader
        onBack={() => router.back()}
        subtitle={t('toolbox.subtitle')}
        title={t('toolbox.title')}
      />
      {entries.map((entry) => (
        <Pressable
          accessibilityLabel={entry.label}
          accessibilityRole="button"
          key={entry.path}
          onPress={() => router.push({ pathname: entry.path, params: { serverId } })}
          testID={entry.testID}
        >
          {({ pressed }) => (
            <Card style={{ opacity: pressed ? theme.opacity : 1 }}>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  gap: theme.spacing['3'],
                  minHeight: layoutConfig.touchTargetMin,
                }}
              >
                <View
                  style={{
                    alignItems: 'center',
                    backgroundColor: theme.color['brand.soft'],
                    borderRadius: theme.radius.md,
                    height: theme.spacing['12'],
                    justifyContent: 'center',
                    width: theme.spacing['12'],
                  }}
                >
                  <TabIcon
                    color={theme.color['brand.primary']}
                    name="toolbox"
                    size={theme.iconSize.quick}
                  />
                </View>
                <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                  <Text
                    style={{
                      ...textStyle(theme, 'cardTitle'),
                      color: theme.color['text.primary'],
                    }}
                  >
                    {entry.label}
                  </Text>
                  <Text
                    style={{
                      ...textStyle(theme, 'caption'),
                      color: theme.color['text.muted'],
                    }}
                  >
                    {entry.description}
                  </Text>
                </View>
                <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.subtle'] }}>
                  ›
                </Text>
              </View>
            </Card>
          )}
        </Pressable>
      ))}
    </ScrollView>
  );
}
