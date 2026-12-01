import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useAppTheme } from '@/core/theme';
import { BottomSheet, Button, textStyle } from '@/core/ui';

import { ActionMenuGlyph, type ActionMenuGlyphType } from './ActionMenuGlyph';

export interface ActionMenuItem {
  key: string;
  label: string;
  subtitle: string;
  type: ActionMenuGlyphType;
  danger?: boolean;
  testID?: string;
}

interface ActionMenuSheetProps {
  cancelLabel: string;
  cancelTestID?: string;
  children: ReactNode;
  items: readonly ActionMenuItem[];
  onClose: () => void;
  onSelect: (key: string) => void;
  testID: string;
  title: string;
}

export function ActionMenuSheet({
  cancelLabel,
  cancelTestID,
  children,
  items,
  onClose,
  onSelect,
  testID,
  title,
}: ActionMenuSheetProps) {
  const theme = useAppTheme();

  return (
    <BottomSheet onClose={onClose} testID={testID} title={title} visible>
      <View
        style={{
          borderBottomColor: theme.color['border.hairline'],
          borderBottomWidth: theme.borderWidth.hairline,
          gap: theme.spacing['1'],
          marginBottom: theme.spacing['2'],
          paddingBottom: theme.spacing['3'],
        }}
      >
        {children}
      </View>

      <View style={{ gap: theme.spacing['1'] }}>
        {items.map((item) => (
          <ActionRow item={item} key={item.key} onPress={() => onSelect(item.key)} />
        ))}
      </View>

      <View style={{ marginTop: theme.spacing['3'] }}>
        <Button
          fullWidth
          label={cancelLabel}
          onPress={onClose}
          testID={cancelTestID}
          variant="secondary"
        />
      </View>
    </BottomSheet>
  );
}

function ActionRow({ item, onPress }: { item: ActionMenuItem; onPress: () => void }) {
  const theme = useAppTheme();
  const color = item.danger ? theme.color['status.danger'] : theme.color['text.primary'];
  const soft = item.danger ? theme.color['status.dangerBg'] : theme.color['bg.surfaceSoft'];

  return (
    <Pressable
      accessibilityLabel={item.label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed ? soft : 'transparent',
        borderRadius: theme.radius.md,
        flexDirection: 'row',
        gap: theme.spacing['3'],
        minHeight: theme.spacing['8'] + theme.spacing['3'],
        paddingHorizontal: theme.spacing['3'],
        paddingVertical: theme.spacing['2'],
      })}
      testID={item.testID}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: soft,
          borderRadius: theme.radius.md,
          height: theme.spacing['8'],
          justifyContent: 'center',
          width: theme.spacing['8'],
        }}
      >
        <ActionMenuGlyph
          color={color}
          size={theme.iconSize.md}
          strokeWidth={theme.borderWidth.iconStroke}
          type={item.type}
        />
      </View>
      <View style={{ flex: 1, gap: theme.spacing['1'] }}>
        <Text
          style={{
            ...textStyle(theme, 'bodyMedium'),
            color: item.danger ? theme.color['status.dangerText'] : theme.color['text.primary'],
          }}
        >
          {item.label}
        </Text>
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}>
          {item.subtitle}
        </Text>
      </View>
    </Pressable>
  );
}
