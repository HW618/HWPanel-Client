import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme, type Theme } from '@/core/theme';

import { textStyle } from './style';

export type TimelineItemState = 'done' | 'active' | 'error' | 'pending';

export interface TimelineItem {
  id?: string;
  title: string;
  description?: string;
  state: TimelineItemState;
}

export interface TimelineProps {
  items: readonly TimelineItem[];
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface DotColors {
  background: string;
  border: string;
  halo?: string;
}

function dotColors(theme: Theme, state: TimelineItemState): DotColors {
  switch (state) {
    case 'done':
      return { background: theme.color['status.success'], border: theme.color['status.success'] };
    case 'active':
      return {
        background: theme.color['brand.primary'],
        border: theme.color['brand.primary'],
        halo: theme.color['brand.soft'],
      };
    case 'error':
      return { background: theme.color['status.danger'], border: theme.color['status.danger'] };
    case 'pending':
    default:
      return { background: theme.color['bg.surface'], border: theme.color['border.control'] };
  }
}

/**
 * Vertical state timeline for certificate issuance and task execution. Dot
 * colours only use semantic tokens; pending rows use muted text.
 */
export function Timeline({ items, style, testID }: TimelineProps) {
  const theme = useAppTheme();

  return (
    <View style={[{ gap: 0 }, style]} testID={testID}>
      {items.map((item, index) => {
        const colors = dotColors(theme, item.state);
        const last = index === items.length - 1;
        const muted = item.state === 'pending';
        return (
          <View
            key={item.id ?? `${index}-${item.title}`}
            style={{ flexDirection: 'row', gap: theme.spacing['3'] }}
            testID={testID ? `${testID}-item-${index}` : undefined}
          >
            <View style={{ alignItems: 'center', width: theme.iconSize.md }}>
              <View
                style={{
                  alignItems: 'center',
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  borderRadius: theme.radius.pill,
                  borderWidth: theme.borderWidth.focus,
                  height: theme.spacing['3'],
                  justifyContent: 'center',
                  marginTop: theme.spacing['1'],
                  width: theme.spacing['3'],
                  ...(colors.halo != null
                    ? {
                        shadowColor: colors.halo,
                        shadowOpacity: 1,
                        shadowRadius: theme.spacing['1'],
                        shadowOffset: { width: 0, height: 0 },
                      }
                    : {}),
                }}
                testID={testID ? `${testID}-dot-${index}` : undefined}
              />
              {!last ? (
                <View
                  style={{
                    backgroundColor: theme.color['border.hairline'],
                    flex: 1,
                    marginVertical: theme.spacing['1'],
                    minHeight: theme.spacing['4'],
                    width: theme.borderWidth.hairline,
                  }}
                />
              ) : null}
            </View>
            <View
              style={{
                flex: 1,
                gap: theme.spacing['1'],
                paddingBottom: last ? 0 : theme.spacing['4'],
              }}
            >
              <Text
                style={{
                  ...textStyle(theme, 'bodyMedium'),
                  color: muted ? theme.color['text.muted'] : theme.color['text.primary'],
                }}
              >
                {item.title}
              </Text>
              {item.description ? (
                <Text
                  style={{
                    ...textStyle(theme, 'caption'),
                    color: theme.color['text.muted'],
                  }}
                >
                  {item.description}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
