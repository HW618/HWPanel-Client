import { useRef } from 'react';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/core/theme';

import { Button } from './Button';
import { Chip } from './Chip';
import { SearchPill } from './SearchPill';
import { Switch } from './Switch';
import { textStyle } from './style';

export interface LogStreamLabels {
  searchPlaceholder: string;
  follow: string;
  copy: string;
}

export interface LogStreamBoxProps {
  lines: readonly string[];
  labels: LogStreamLabels;
  search?: string;
  onSearchChange?: (value: string) => void;
  follow?: boolean;
  onToggleFollow?: (value: boolean) => void;
  lineCount?: number;
  lineCountOptions?: readonly number[];
  onLineCountChange?: (count: number) => void;
  onCopy?: () => void;
  height?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function escapePattern(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightLine(
  line: string,
  search: string | undefined,
  highlightColor: string,
): ReactNode {
  const needle = search?.trim() ?? '';
  if (!needle) {
    return line;
  }

  const parts = line.split(new RegExp(`(${escapePattern(needle)})`, 'gi'));
  const normalized = needle.toLowerCase();

  return parts.map((part, index) =>
    part.toLowerCase() === normalized ? (
      <Text key={index} style={{ color: highlightColor }} testID="log-highlight">
        {part}
      </Text>
    ) : (
      part
    ),
  );
}

export function LogStreamBox({
  lines,
  labels,
  search,
  onSearchChange,
  follow = false,
  onToggleFollow,
  lineCount,
  lineCountOptions,
  onLineCountChange,
  onCopy,
  height,
  style,
  testID,
}: LogStreamBoxProps) {
  const theme = useAppTheme();
  const scrollRef = useRef<ScrollView>(null);
  const hasToolbar = Boolean(onSearchChange || onToggleFollow || onLineCountChange || onCopy);

  return (
    <View
      style={[
        {
          backgroundColor: theme.color['bg.surface'],
          borderColor: theme.color['border.hairline'],
          borderRadius: theme.radius.md,
          borderWidth: theme.borderWidth.hairline,
          overflow: 'hidden',
        },
        style,
      ]}
      testID={testID}
    >
      {hasToolbar ? (
        <View
          style={{
            backgroundColor: theme.color['bg.surface'],
            borderBottomColor: theme.color['border.hairline'],
            borderBottomWidth: theme.borderWidth.hairline,
            gap: theme.spacing['2'],
            padding: theme.spacing['2'],
          }}
        >
          {onSearchChange ? (
            <SearchPill
              onChangeText={onSearchChange}
              placeholder={labels.searchPlaceholder}
              value={search ?? ''}
            />
          ) : null}
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: theme.spacing['2'],
            }}
          >
            {onLineCountChange && lineCountOptions
              ? lineCountOptions.map((option) => (
                  <Chip
                    key={option}
                    label={String(option)}
                    onPress={() => onLineCountChange(option)}
                    selected={option === lineCount}
                  />
                ))
              : null}
            <View style={{ flex: 1 }} />
            {onToggleFollow ? (
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  gap: theme.spacing['1'],
                }}
              >
                <Text
                  style={{
                    ...textStyle(theme, 'caption'),
                    color: theme.color['text.muted'],
                  }}
                >
                  {labels.follow}
                </Text>
                <Switch
                  accessibilityLabel={labels.follow}
                  onValueChange={onToggleFollow}
                  value={follow}
                />
              </View>
            ) : null}
            {onCopy ? <Button label={labels.copy} onPress={onCopy} variant="ghost" /> : null}
          </View>
        </View>
      ) : null}
      <View
        style={{
          backgroundColor: theme.color['bg.codeBlock'],
          ...(height ? { height } : { minHeight: theme.spacing['8'] * 3 }),
        }}
      >
        <ScrollView
          nestedScrollEnabled
          onContentSizeChange={() => {
            if (follow) {
              scrollRef.current?.scrollToEnd({ animated: false });
            }
          }}
          ref={scrollRef}
          style={height ? StyleSheet.absoluteFill : undefined}
        >
          <ScrollView horizontal nestedScrollEnabled>
            <View
              style={{
                minWidth: '100%',
                padding: theme.spacing['2'],
              }}
            >
              {lines.map((line, index) => (
                <Text
                  key={index}
                  numberOfLines={1}
                  selectable
                  style={{
                    ...textStyle(theme, 'code'),
                    color: theme.color['text.code'],
                  }}
                >
                  {highlightLine(line, search, theme.color['status.warning'])}
                </Text>
              ))}
            </View>
          </ScrollView>
        </ScrollView>
      </View>
    </View>
  );
}
