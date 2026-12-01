import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import {
  DEFAULT_NAV_TABS,
  NAV_OPTIONAL_LIMIT,
  OPTIONAL_FEATURE_PAGES,
  featurePageOf,
  visibleFeatureTabs,
  type OptionalFeaturePageId,
} from '@/core/navigation/featurePages';
import { useLayoutPreferencesStore } from '@/core/preferences/layoutPreferences';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Button, Card, Card as SurfaceCard, Switch, TabIcon, textStyle } from '@/core/ui';

import { SettingsPageHeader } from '../components/SettingsPageHeader';

export function NavigationSettingsScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const savedTabs = useLayoutPreferencesStore((state) => state.navTabs);
  const setNavTabs = useLayoutPreferencesStore((state) => state.setNavTabs);
  const [draft, setDraft] = useState<OptionalFeaturePageId[]>([...savedTabs]);

  useFocusEffect(
    useCallback(() => {
      setDraft([...savedTabs]);
    }, [savedTabs]),
  );

  const atLimit = draft.length >= NAV_OPTIONAL_LIMIT;
  const fixedPages = [featurePageOf('overview'), featurePageOf('settings')];
  const preview = visibleFeatureTabs(draft);

  const toggle = (id: OptionalFeaturePageId) => {
    if (draft.includes(id)) {
      setDraft((current) => current.filter((item) => item !== id));
      return;
    }
    if (atLimit) {
      return;
    }
    setDraft((current) => [...current, id]);
  };

  return (
    <View style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          gap: theme.spacing.cardGap,
          paddingBottom: insets.bottom + layoutConfig.touchTargetMin + theme.spacing['6'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: insets.top + theme.spacing['3'],
        }}
        testID="navigation-settings-scroll"
      >
        <SettingsPageHeader
          title={t('settings.navigation.title')}
          testID="navigation-settings-title"
        />

        <Card testID="navigation-settings-notice">
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('settings.navigation.limitHelp', { count: NAV_OPTIONAL_LIMIT })}
          </Text>
        </Card>

        <Card testID="navigation-settings-preset">
          <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
            {t('settings.navigation.preset')}
          </Text>
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['text.muted'],
              marginBottom: theme.spacing['3'],
            }}
          >
            {t('settings.navigation.presetHelp')}
          </Text>
          <Button
            fullWidth
            label={t('settings.navigation.preset')}
            onPress={() => setDraft([])}
            testID="navigation-preset-minimal"
            variant="secondary"
          />
        </Card>

        <SurfaceCard padded={false} testID="navigation-fixed-pages">
          <Text
            style={{
              ...textStyle(theme, 'sectionTitle'),
              color: theme.color['text.primary'],
              paddingHorizontal: theme.spacing.cardPadding,
              paddingTop: theme.spacing['3'],
            }}
          >
            {t('settings.navigation.fixed')}
          </Text>
          {fixedPages.map((page, index) => (
            <View
              key={page.id}
              style={{
                alignItems: 'center',
                borderTopColor: theme.color['border.hairline'],
                borderTopWidth: index === 0 ? 0 : theme.borderWidth.hairline,
                flexDirection: 'row',
                gap: theme.spacing['3'],
                minHeight: theme.spacing['8'] + theme.spacing['5'],
                paddingHorizontal: theme.spacing.cardPadding,
                paddingVertical: theme.spacing['2'],
              }}
            >
              <PageIcon pageId={page.id} />
              <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                <Text
                  style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'] }}
                >
                  {t(page.labelKey)}
                </Text>
                <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
                  {t(page.descriptionKey)}
                </Text>
              </View>
              <Text
                style={{
                  ...textStyle(theme, 'badge'),
                  color: theme.color['text.subtle'],
                }}
              >
                {t('settings.navigation.fixedBadge')}
              </Text>
            </View>
          ))}
        </SurfaceCard>

        <SurfaceCard padded={false} testID="navigation-optional-pages">
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: theme.spacing['2'],
              justifyContent: 'space-between',
              paddingHorizontal: theme.spacing.cardPadding,
              paddingTop: theme.spacing['3'],
            }}
          >
            <Text
              style={{ ...textStyle(theme, 'sectionTitle'), color: theme.color['text.primary'] }}
            >
              {t('settings.navigation.optional')}
            </Text>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('settings.navigation.limitCount', {
                count: draft.length,
                limit: NAV_OPTIONAL_LIMIT,
              })}
            </Text>
          </View>
          {OPTIONAL_FEATURE_PAGES.map((page, index) => {
            const enabled = draft.includes(page.id);
            const blocked = !enabled && atLimit;
            return (
              <View
                key={page.id}
                style={{
                  alignItems: 'center',
                  borderTopColor: theme.color['border.hairline'],
                  borderTopWidth: index === 0 ? 0 : theme.borderWidth.hairline,
                  flexDirection: 'row',
                  gap: theme.spacing['3'],
                  minHeight: theme.spacing['8'] + theme.spacing['5'],
                  paddingHorizontal: theme.spacing.cardPadding,
                  paddingVertical: theme.spacing['2'],
                }}
              >
                <PageIcon pageId={page.id} />
                <View style={{ flex: 1, gap: theme.spacing['1'] }}>
                  <Text
                    style={{
                      ...textStyle(theme, 'bodyMedium'),
                      color: theme.color['text.primary'],
                    }}
                  >
                    {t(page.labelKey)}
                  </Text>
                  <Text
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                  >
                    {t(page.descriptionKey)}
                  </Text>
                </View>
                <Switch
                  accessibilityLabel={t(page.labelKey)}
                  disabled={blocked}
                  onValueChange={() => toggle(page.id)}
                  testID={`navigation-option-${page.id}`}
                  value={enabled}
                />
              </View>
            );
          })}
        </SurfaceCard>

        <SurfaceCard testID="navigation-preview">
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
              {t('settings.navigation.preview')}
            </Text>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('settings.navigation.tabCount', { count: preview.length })}
            </Text>
          </View>
          <View
            style={{
              backgroundColor: theme.color['bg.surfaceSoft'],
              borderRadius: theme.radius.md,
              flexDirection: 'row',
              marginTop: theme.spacing['3'],
              paddingVertical: theme.spacing['2'],
            }}
          >
            {preview.map((page, index) => (
              <View
                key={page.id}
                style={{ alignItems: 'center', flex: 1, gap: theme.spacing['1'] }}
              >
                <TabIcon
                  color={index === 0 ? theme.color['brand.primary'] : theme.color['text.muted']}
                  name={page.icon}
                  size={theme.iconSize.md}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    ...textStyle(theme, 'tabLabel'),
                    color: index === 0 ? theme.color['brand.primary'] : theme.color['text.muted'],
                  }}
                >
                  {t(page.labelKey)}
                </Text>
              </View>
            ))}
          </View>
        </SurfaceCard>
      </ScrollView>

      <View
        style={{
          backgroundColor: theme.color['bg.canvas'],
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          flexDirection: 'row',
          gap: theme.spacing['2'],
          paddingBottom: insets.bottom + theme.spacing['3'],
          paddingHorizontal: theme.spacing.pageHorizontal,
          paddingTop: theme.spacing['3'],
        }}
      >
        <View style={{ flex: 1 }}>
          <Button
            fullWidth
            label={t('settings.navigation.reset')}
            onPress={() => setDraft([...DEFAULT_NAV_TABS])}
            testID="navigation-reset"
            variant="secondary"
          />
        </View>
        <View style={{ flex: 1.4 }}>
          <Button
            fullWidth
            label={t('settings.navigation.save')}
            onPress={() => {
              setNavTabs(draft);
              router.back();
            }}
            testID="navigation-save"
          />
        </View>
      </View>
    </View>
  );
}

function PageIcon({ pageId }: { pageId: OptionalFeaturePageId | 'overview' | 'settings' }) {
  const theme = useAppTheme();
  const page = featurePageOf(pageId);

  return (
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
      <TabIcon color={theme.color['brand.primary']} name={page.icon} size={theme.iconSize.md} />
    </View>
  );
}
