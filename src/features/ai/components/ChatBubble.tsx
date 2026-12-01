import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme, type Theme } from '@/core/theme';
import { StatusChip, textStyle } from '@/core/ui';

export type ChatRole = 'user' | 'assistant';
export type ChatToolState = 'read-only' | 'success' | 'failed';

export interface ChatToolCall {
  id?: string;
  /** Tool name from the server allow-list, shown in monospace. */
  name: string;
  params?: string;
  state: ChatToolState;
  /** Localized state label supplied by the screen (i18n lives outside). */
  stateLabel: string;
}

export interface ChatBubbleProps {
  role: ChatRole;
  text: string;
  toolCalls?: readonly ChatToolCall[];
  /** Source footnotes: instance + query time + read-only marker. */
  sources?: readonly string[];
  time?: string;
  /** Set when the answer was cut by the round/length/time limit. */
  truncatedLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function toolStateColor(theme: Theme, state: ChatToolState): string {
  switch (state) {
    case 'success':
      return theme.color['status.successText'];
    case 'failed':
      return theme.color['status.dangerText'];
    case 'read-only':
    default:
      return theme.color['text.muted'];
  }
}

/**
 * AI answer / question bubble (roadmap R0). Text-bearing bubbles are
 * data-driven; user content is never rendered as instructions.
 */
export function ChatBubble({
  role,
  text,
  toolCalls = [],
  sources = [],
  time,
  truncatedLabel,
  style,
  testID,
}: ChatBubbleProps) {
  const theme = useAppTheme();
  const user = role === 'user';
  const bubbleBackground = user ? theme.color['brand.primary'] : theme.color['bg.surface'];
  const bodyColor = user ? theme.color['text.onBrand'] : theme.color['text.primary'];
  const subtleColor = user ? theme.color['text.onBrand'] : theme.color['text.muted'];

  return (
    <View
      style={[{ alignItems: user ? 'flex-end' : 'flex-start' }, style]}
      testID={testID}
    >
      <View
        style={{
          backgroundColor: bubbleBackground,
          borderColor: theme.color['border.hairline'],
          borderRadius: theme.radius.lg,
          borderWidth: user ? 0 : theme.borderWidth.hairline,
          gap: theme.spacing['2'],
          maxWidth: '86%',
          paddingHorizontal: theme.spacing['3'],
          paddingVertical: theme.spacing['3'],
        }}
      >
        {toolCalls.length > 0 ? (
          <View style={{ gap: theme.spacing['1'] }}>
            {toolCalls.map((call, index) => (
              <View
                key={call.id ?? `${index}-${call.name}`}
                style={{
                  backgroundColor: theme.color['bg.surfaceSoft'],
                  borderRadius: theme.radius.xs,
                  gap: theme.spacing['1'],
                  paddingHorizontal: theme.spacing['2'],
                  paddingVertical: theme.spacing['2'],
                }}
                testID={testID ? `${testID}-tool-${index}` : undefined}
              >
                <View
                  style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      ...textStyle(theme, 'code'),
                      color: theme.color['text.secondary'],
                      flex: 1,
                    }}
                  >
                    {call.name}
                  </Text>
                  <Text
                    style={{
                      ...textStyle(theme, 'badge'),
                      color: toolStateColor(theme, call.state),
                    }}
                  >
                    {call.stateLabel}
                  </Text>
                </View>
                {call.params ? (
                  <Text
                    numberOfLines={2}
                    style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'] }}
                  >
                    {call.params}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        <Text style={{ ...textStyle(theme, 'body'), color: bodyColor }}>{text}</Text>

        {sources.length > 0 ? (
          <View
            style={{
              borderTopColor: theme.color['border.hairline'],
              borderTopWidth: theme.borderWidth.hairline,
              gap: theme.spacing['1'],
              paddingTop: theme.spacing['2'],
            }}
          >
            {sources.map((source) => (
              <Text
                key={source}
                style={{ ...textStyle(theme, 'caption'), color: subtleColor }}
              >
                {source}
              </Text>
            ))}
          </View>
        ) : null}

        {truncatedLabel ? (
          <StatusChip label={truncatedLabel} tone="warning" />
        ) : null}

        {time ? (
          <Text style={{ ...textStyle(theme, 'badge'), color: subtleColor }}>{time}</Text>
        ) : null}
      </View>
    </View>
  );
}
