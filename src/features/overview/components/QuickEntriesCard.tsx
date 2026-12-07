import { Pressable, Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import {
  QUICK_ENTRY_LIMIT,
  type FeaturePageDefinition,
  type OptionalFeaturePageId,
} from '@/core/navigation/featurePages';
import { useAppTheme } from '@/core/theme';
import { Card, TabIcon, textStyle } from '@/core/ui';

interface QuickEntriesCardProps {
  entries: readonly FeaturePageDefinition[];
  onOpen: (id: OptionalFeaturePageId) => void;
  onOpenAll: () => void;
}

export function QuickEntriesCard({ entries, onOpen, onOpenAll }: QuickEntriesCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const visible = entries.slice(0, QUICK_ENTRY_LIMIT);

  const tile = (
    key: string,
    label: string,
    icon: FeaturePageDefinition['icon'],
    onPress: () => void,
    testID: string,
  ) => (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      key={key}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed ? theme.color['bg.surfaceMuted'] : 'transparent',
        borderRadius: theme.radius.md,
        flex: 1,
        gap: theme.spacing['1'],
        minWidth: 0,
        paddingHorizontal: 0,
        paddingVertical: theme.spacing['2'],
      })}
      testID={testID}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: theme.color['brand.soft'],
          borderRadius: theme.radius.sm,
          height: theme.spacing['8'],
          justifyContent: 'center',
          width: theme.spacing['8'],
        }}
      >
        <TabIcon color={theme.color['brand.primary']} name={icon} size={theme.iconSize.lg} />
      </View>
      <Text
        numberOfLines={1}
        style={{
          ...textStyle(theme, 'caption'),
          color: theme.color['text.primary'],
          textAlign: 'center',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <Card testID="overview-quick-entries">
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
          {t('overview.quick.title')}
        </Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={theme.spacing['2']}
          onPress={onOpenAll}
          testID="overview-all-features-row"
        >
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['brand.primary'],
            }}
          >
            {t('overview.allFeatures')}
          </Text>
        </Pressable>
      </View>
      <View
        style={{
          flexDirection: 'row',
          gap: theme.spacing['1'],
          marginTop: theme.spacing['3'],
        }}
      >
        {visible.map((entry) =>
          tile(
            entry.id,
            t(entry.labelKey),
            entry.icon,
            () => onOpen(entry.id as OptionalFeaturePageId),
            `overview-quick-${entry.id}`,
          ),
        )}
      </View>
    </Card>
  );
}
