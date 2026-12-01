import { Pressable, Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import type { ServerRecord } from '@/core/servers';
import { useAppTheme } from '@/core/theme';
import { BottomSheet, Button, Chip, textStyle } from '@/core/ui';

export interface SwitchServerSheetProps {
  visible: boolean;
  servers: readonly ServerRecord[];
  currentId: string;
  onSelect: (serverId: string) => void;
  onClose: () => void;
  onViewAll: () => void;
  onAdd: () => void;
}

/** `sheet-server-switcher` (contracts/local/routes.md §3). */
export function SwitchServerSheet({
  visible,
  servers,
  currentId,
  onSelect,
  onClose,
  onViewAll,
  onAdd,
}: SwitchServerSheetProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();

  return (
    <BottomSheet
      onClose={onClose}
      testID="sheet-server-switcher"
      title={t('overview.switch.title')}
      visible={visible}
    >
      <View style={{ gap: theme.spacing['1'], marginBottom: theme.spacing['4'] }}>
        {servers.map((server) => {
          const current = server.id === currentId;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: current }}
              key={server.id}
              onPress={() => onSelect(server.id)}
              style={({ pressed }) => ({
                alignItems: 'center',
                backgroundColor: pressed ? theme.color['bg.surfaceSoft'] : 'transparent',
                borderRadius: theme.radius.md,
                flexDirection: 'row',
                gap: theme.spacing['3'],
                minHeight: theme.spacing['8'] + theme.spacing['4'],
                paddingHorizontal: theme.spacing['3'],
              })}
            >
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{ ...textStyle(theme, 'body'), color: theme.color['text.primary'] }}
                >
                  {server.name}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}
                >
                  {server.endpoint}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: theme.spacing['2'] }}>
                {server.isDefault ? <Chip label={t('overview.switch.default')} /> : null}
                {current ? <Chip label={t('overview.switch.current')} selected /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ gap: theme.spacing['2'] }}>
        <Button
          fullWidth
          label={t('overview.switch.viewAll')}
          onPress={onViewAll}
          variant="secondary"
        />
        <Button fullWidth label={t('overview.switch.add')} onPress={onAdd} variant="ghost" />
      </View>
    </BottomSheet>
  );
}
