import { useRouter } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { useLayoutPreferencesStore } from '@/core/preferences/layoutPreferences';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';

import type { OptionalFeaturePageId } from './featurePages';

interface FeatureBackLinkProps {
  pageId: OptionalFeaturePageId;
  testID?: string;
}

/**
 * A feature page reached from the overview quick entries remains a standalone
 * page. When it is not pinned to the bottom bar, this gives it an explicit
 * return path instead of relying on platform back behaviour.
 */
export function FeatureBackLink({ pageId, testID }: FeatureBackLinkProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const theme = useAppTheme();
  const navTabs = useLayoutPreferencesStore((store) => store.navTabs);

  if (navTabs.includes(pageId)) {
    return null;
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.navigate('/(tabs)/overview')}
      style={({ pressed }) => ({
        alignItems: 'center',
        alignSelf: 'flex-start',
        flexDirection: 'row',
        gap: theme.spacing['1'],
        minHeight: layoutConfig.touchTargetMin,
        opacity: pressed ? theme.opacity : 1,
      })}
      testID={testID}
    >
      <ChevronLeftIcon
        color={theme.color['brand.primary']}
        size={theme.iconSize.md}
        strokeWidth={theme.borderWidth.iconStroke}
      />
      <Text
        style={{
          color: theme.color['brand.primary'],
          fontFamily: theme.typography.bodyMedium.fontFamily,
          fontSize: theme.typography.bodyMedium.fontSize,
          fontWeight: theme.typography.bodyMedium.fontWeight,
          lineHeight: theme.typography.bodyMedium.lineHeight,
        }}
      >
        {t('navigation.backToOverview')}
      </Text>
    </Pressable>
  );
}
