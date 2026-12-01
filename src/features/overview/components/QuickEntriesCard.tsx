import { Pressable, Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import type { FeaturePageDefinition, OptionalFeaturePageId } from '@/core/navigation/featurePages';
import { useAppTheme } from '@/core/theme';
import { Card, TabIcon, textStyle } from '@/core/ui';

interface QuickEntriesCardProps {
  entries: readonly FeaturePageDefinition[];
  onOpen: (id: OptionalFeaturePageId) => void;
}

export function QuickEntriesCard({ entries, onOpen }: QuickEntriesCardProps) {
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
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {t('overview.quick.subtitle')}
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
              flexBasis: '22%',
              flexGrow: 1,
              gap: theme.spacing['1'],
              minHeight: theme.spacing['8'] + theme.spacing['6'],
              paddingVertical: theme.spacing['2'],
            })}
            testID={`overview-quick-${entry.id}`}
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
                name={entry.icon}
                size={theme.iconSize.md}
              />
            </View>
            <Text
              numberOfLines={1}
              style={{ ...textStyle(theme, 'caption'), color: theme.color['text.primary'] }}
            >
              {t(entry.labelKey)}
            </Text>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}
