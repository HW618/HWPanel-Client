import { Pressable, Text } from 'react-native';

import { useAppTheme } from '@/core/theme';
import { ChevronDownIcon } from '@/core/ui/icons/ChevronDownIcon';
import { StatusDot } from '@/core/ui/StatusDot';
import { textStyle } from '@/core/ui/style';

export interface ServerSwitchPillProps {
  name: string;
  online: boolean;
  onPress: () => void;
  testID?: string;
}

/** Top-left server capsule (design-spec §3.1). */
export function ServerSwitchPill({ name, online, onPress, testID }: ServerSwitchPillProps) {
  const theme = useAppTheme();

  return (
    <Pressable
      accessibilityLabel={name}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: theme.color['bg.pillGlass'],
        borderRadius: theme.radius.pill,
        flexDirection: 'row',
        gap: theme.spacing['2'],
        height: theme.spacing['8'] + theme.spacing['2'],
        maxWidth: '72%',
        opacity: pressed ? theme.opacityTokens.offlineCard : 1,
        paddingHorizontal: theme.spacing['3'],
      })}
      testID={testID}
    >
      <StatusDot glow tone={online ? 'success' : 'danger'} />
      <Text
        numberOfLines={1}
        style={{
          ...textStyle(theme, 'bodyMedium'),
          color: theme.color['text.primary'],
          flexShrink: 1,
        }}
      >
        {name}
      </Text>
      <ChevronDownIcon
        color={theme.color['text.muted']}
        size={theme.iconSize.sm}
        strokeWidth={theme.borderWidth.iconStroke}
      />
    </Pressable>
  );
}
