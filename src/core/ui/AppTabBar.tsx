import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import { usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import {
  TAB_ROOT_PATHS,
  visibleFeatureTabs,
  type FeaturePageDefinition,
} from '@/core/navigation/featurePages';
import { useLayoutPreferencesStore } from '@/core/preferences/layoutPreferences';
import { appConfig, BLUR_INTENSITY, layoutConfig, useAppTheme } from '@/core/theme';

import { TabIcon } from './icons/TabIcon';

export function AppTabBar({ state, navigation }: BottomTabBarProps) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const navTabs = useLayoutPreferencesStore((store) => store.navTabs);

  if (!TAB_ROOT_PATHS.has(pathname)) {
    return null;
  }

  const visiblePages = visibleFeatureTabs(navTabs);
  const visibleRoutes = visiblePages.flatMap((page) => {
    const index = state.routes.findIndex((route) => route.name === page.routeName);
    const route = state.routes[index];
    return route == null ? [] : [{ index, page, route }];
  });

  const blurTint = theme.mode === 'dark' ? 'dark' : 'light';

  return (
    <BlurView
      testID="app-tab-bar"
      intensity={BLUR_INTENSITY.tabBar}
      tint={blurTint}
      experimentalBlurMethod="dimezisBlurView"
      style={[
        styles.bar,
        {
          height: layoutConfig.tabBarHeight + insets.bottom,
          paddingBottom: insets.bottom,
          backgroundColor: theme.color['bg.tabBarGlass'],
          borderTopColor: theme.color['border.hairline'],
          borderTopWidth: theme.borderWidth.hairline,
          gap: theme.spacing['2'],
          paddingTop: theme.spacing['1'],
        },
      ]}
    >
      {visibleRoutes.map(
        ({
          index,
          page,
          route,
        }: {
          index: number;
          page: FeaturePageDefinition;
          route: (typeof state.routes)[number];
        }) => {
          const focused = state.index === index;
          const tint = focused ? theme.color['brand.primary'] : theme.color['text.muted'];

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={t(page.labelKey)}
              accessibilityState={{ selected: focused }}
              onPress={() => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigation.navigate(route.name);
                }
              }}
              style={[styles.item, { gap: theme.spacing['1'] }]}
            >
              <TabIcon name={page.icon} size={theme.iconSize.xl} color={tint} />
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  {
                    color: tint,
                    fontFamily: theme.typography.tabLabel.fontFamily,
                    fontSize: theme.typography.tabLabel.fontSize,
                    fontWeight: theme.typography.tabLabel.fontWeight,
                    letterSpacing: theme.typography.tabLabel.letterSpacing,
                    lineHeight: theme.typography.tabLabel.lineHeight,
                  },
                ]}
              >
                {t(page.labelKey)}
              </Text>
              <View
                style={{
                  width: appConfig.tabBar.activeDotSize,
                  height: appConfig.tabBar.activeDotSize,
                  borderRadius: theme.radius.pill,
                  backgroundColor: focused ? theme.color['brand.primary'] : 'transparent',
                }}
              />
            </Pressable>
          );
        },
      )}
    </BlurView>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    textAlign: 'center',
  },
});
