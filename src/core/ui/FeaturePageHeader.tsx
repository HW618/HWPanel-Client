import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';

import { ChevronLeftIcon } from './icons/ChevronLeftIcon';
import { textStyle } from './style';

interface FeaturePageHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
}

export function FeaturePageHeader({ title, subtitle, onBack, right }: FeaturePageHeaderProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  return (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: theme.spacing['2'],
        minHeight: layoutConfig.touchTargetMin,
      }}
    >
      {onBack != null ? (
        <Pressable
          accessibilityLabel={t('navigation.back')}
          accessibilityRole="button"
          hitSlop={theme.spacing['2']}
          onPress={onBack}
          style={({ pressed }) => ({
            alignItems: 'center',
            height: layoutConfig.touchTargetMin,
            justifyContent: 'center',
            opacity: pressed ? theme.opacity : 1,
            width: layoutConfig.touchTargetMin,
          })}
        >
          <ChevronLeftIcon
            color={theme.color['text.primary']}
            size={theme.iconSize.lg}
            strokeWidth={theme.borderWidth.iconStroke}
          />
        </Pressable>
      ) : null}
      <View style={{ flex: 1, gap: theme.spacing['1'] }}>
        <Text
          numberOfLines={1}
          style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'] }}
        >
          {title}
        </Text>
        {subtitle != null ? (
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}
