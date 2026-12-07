import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import {
  DEFAULT_QUICK_ENTRIES,
  OPTIONAL_FEATURE_PAGES,
  QUICK_ENTRY_LIMIT,
  configuredQuickEntries,
  type OptionalFeaturePageId,
} from '@/core/navigation/featurePages';
import { useLayoutPreferencesStore } from '@/core/preferences/layoutPreferences';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { Button, Card, Card as SurfaceCard, Switch, TabIcon, textStyle } from '@/core/ui';

import { SettingsPageHeader } from '../components/SettingsPageHeader';

export function QuickEntriesSettingsScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const savedEntries = useLayoutPreferencesStore((state) => state.quickEntries);
  const setQuickEntries = useLayoutPreferencesStore((state) => state.setQuickEntries);
  const [draft, setDraft] = useState<OptionalFeaturePageId[]>([...savedEntries]);

  useFocusEffect(
    useCallback(() => {
      setDraft([...savedEntries]);
    }, [savedEntries]),
  );

  const preview = configuredQuickEntries(draft);
  const onlyOne = draft.length === 1;
  const atLimit = draft.length >= QUICK_ENTRY_LIMIT;

  const toggle = (id: OptionalFeaturePageId) => {
    if (draft.includes(id)) {
      if (onlyOne) {
        return;
      }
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
        testID="quick-entries-settings-scroll"
      >
        <SettingsPageHeader
          title={t('settings.quickEntries.title')}
          testID="quick-entries-settings-title"
        />

        <Card testID="quick-entries-notice">
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
            {t('settings.quickEntries.notice')}
          </Text>
        </Card>

        <SurfaceCard padded={false} testID="quick-entries-options">
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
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
              {t('settings.quickEntries.count', { count: draft.length })}
            </Text>
          </View>
          {OPTIONAL_FEATURE_PAGES.map((page, index) => {
            const enabled = draft.includes(page.id);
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
                  <TabIcon
                    color={theme.color['brand.primary']}
                    name={page.icon}
                    size={theme.iconSize.md}
                  />
                </View>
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
                  disabled={enabled ? onlyOne : atLimit}
                  onValueChange={() => toggle(page.id)}
                  testID={`quick-option-${page.id}`}
                  value={enabled}
                />
              </View>
            );
          })}
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['text.subtle'],
              paddingBottom: theme.spacing['1'],
              paddingHorizontal: theme.spacing.cardPadding,
              paddingTop: theme.spacing['2'],
            }}
          >
            {t('settings.quickEntries.limit')}
          </Text>
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['text.subtle'],
              paddingBottom: theme.spacing['3'],
              paddingHorizontal: theme.spacing.cardPadding,
              paddingTop: theme.spacing['1'],
            }}
          >
            {t('settings.quickEntries.atLeastOne')}
          </Text>
        </SurfaceCard>

        <SurfaceCard testID="quick-entries-preview">
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
              {t('settings.quickEntries.preview')}
            </Text>
            <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
              {t('settings.quickEntries.count', { count: preview.length })}
            </Text>
          </View>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: theme.spacing['2'],
              marginTop: theme.spacing['3'],
            }}
          >
            {preview.map((page) => (
              <View
                key={page.id}
                style={{
                  alignItems: 'center',
                  backgroundColor: theme.color['bg.surfaceSoft'],
                  borderRadius: theme.radius.md,
                  gap: theme.spacing['1'],
                  minWidth: theme.spacing['8'] + theme.spacing['6'],
                  paddingHorizontal: theme.spacing['3'],
                  paddingVertical: theme.spacing['2'],
                }}
              >
                <TabIcon
                  color={theme.color['brand.primary']}
                  name={page.icon}
                  size={theme.iconSize.md}
                />
                <Text
                  style={{ ...textStyle(theme, 'caption'), color: theme.color['text.primary'] }}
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
            label={t('settings.quickEntries.reset')}
            onPress={() => setDraft([...DEFAULT_QUICK_ENTRIES])}
            testID="quick-entries-reset"
            variant="secondary"
          />
        </View>
        <View style={{ flex: 1.4 }}>
          <Button
            disabled={draft.length === 0}
            fullWidth
            label={t('settings.quickEntries.save')}
            onPress={() => {
              if (draft.length === 0) {
                return;
              }
              setQuickEntries(draft);
              router.back();
            }}
            testID="quick-entries-save"
          />
        </View>
      </View>
    </View>
  );
}
