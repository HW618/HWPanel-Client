import { Pressable, Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import type { FeaturePageDefinition, OptionalFeaturePageId } from '@/core/navigation/featurePages';
import { useAppTheme } from '@/core/theme';
import { Card, TabIcon, textStyle } from '@/core/ui';

interface QuickEntriesCardProps {
  entries: readonly FeaturePageDefinition[];
  onOpenAll: () => void;
  onOpen: (id: OptionalFeaturePageId) => void;
}

export function QuickEntriesCard({ entries, onOpen, onOpenAll }: QuickEntriesCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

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
          accessibilityLabel={t('overview.quick.all')}
          accessibilityRole="button"
          hitSlop={theme.spacing['2']}
          onPress={onOpenAll}
          style={({ pressed }) => ({ opacity: pressed ? theme.opacity : 1 })}
          testID="overview-all-features"
        >
          <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['brand.primary'] }}>
            {t('overview.quick.all')} ›
          </Text>
        </Pressable>
      </View>
      <View
        style={{
          flexDirection: 'row',
          gap: theme.spacing['2'],
          marginTop: theme.spacing['3'],
        }}
      >
        {entries.map((entry) => (
          <Pressable
            accessibilityLabel={t(entry.labelKey)}
            accessibilityRole="button"
            key={entry.id}
            onPress={() => onOpen(entry.id as OptionalFeaturePageId)}
            style={({ pressed }) => ({
              alignItems: 'center',
              backgroundColor: pressed ? theme.color['bg.surfaceMuted'] : 'transparent',
              borderRadius: theme.radius.md,
              flex: 1,
              gap: theme.spacing['1'],
              minHeight: theme.spacing.quickEntryTile + theme.spacing['6'],
              minWidth: 0,
              paddingVertical: theme.spacing['3'],
            })}
            testID={`overview-quick-${entry.id}`}
          >
            <View
              style={{
                alignItems: 'center',
                backgroundColor: theme.color['brand.soft'],
                borderRadius: theme.radius.md,
                height: theme.spacing.quickEntryTile,
                justifyContent: 'center',
                width: theme.spacing.quickEntryTile,
              }}
            >
              <TabIcon
                color={theme.color['brand.primary']}
                name={entry.icon}
                size={theme.iconSize.quick}
              />
            </View>
            <Text
              numberOfLines={1}
              style={{
                ...textStyle(theme, 'bodyMedium'),
                color: theme.color['text.primary'],
              }}
            >
              {t(entry.labelKey)}
            </Text>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}
