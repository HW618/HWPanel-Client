import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import { IconButton, textStyle } from '@/core/ui';
import { ChevronLeftIcon } from '@/core/ui/icons/ChevronLeftIcon';

interface SettingsPageHeaderProps {
  title: string;
  testID?: string;
}

export function SettingsPageHeader({ title, testID }: SettingsPageHeaderProps) {
  const router = useRouter();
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
      <IconButton
        accessibilityLabel={t('settings.title')}
        icon={
          <ChevronLeftIcon
            color={theme.color['text.primary']}
            size={theme.iconSize.md}
            strokeWidth={theme.borderWidth.iconStroke}
          />
        }
        onPress={() => router.back()}
        testID={testID ? `${testID}-back` : undefined}
      />
      <Text
        numberOfLines={1}
        style={{ ...textStyle(theme, 'navTitle'), color: theme.color['text.primary'], flex: 1 }}
        testID={testID}
      >
        {title}
      </Text>
    </View>
  );
}
