import { Pressable, Text, View, type DimensionValue } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import { Card, SegmentedControl, textStyle } from '@/core/ui';

import type { ProcessRow, ProcessSort } from '../api/types';

export interface ProcessTopCardProps {
  rows: readonly ProcessRow[];
  sort: ProcessSort;
  onChangeSort: (sort: ProcessSort) => void;
  /** Opens the full read-only process table (AC-03.2). */
  onPressMore?: () => void;
  testID?: string;
}

const MAX_ROWS = 5;

/** Read-only process Top 5 (contracts/api/monitor.md §3.5: no kill actions). */
export function ProcessTopCard({
  rows,
  sort,
  onChangeSort,
  onPressMore,
  testID,
}: ProcessTopCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const visible = rows.slice(0, MAX_ROWS);

  return (
    <Card testID={testID}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
          <Text style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}>
            {t('overview.process.title')}
          </Text>
          <Text
            style={{
              ...textStyle(theme, 'badge'),
              backgroundColor: theme.color['bg.surfaceSoft'],
              borderRadius: theme.radius.xs,
              color: theme.color['text.muted'],
              overflow: 'hidden',
              paddingHorizontal: theme.spacing['2'],
              paddingVertical: theme.spacing['1'],
            }}
          >
            {t('overview.process.readOnly')}
          </Text>
        </View>
        {onPressMore != null ? (
          <Pressable accessibilityRole="button" hitSlop={theme.spacing['2']} onPress={onPressMore}>
            <Text
              style={{
                ...textStyle(theme, 'caption'),
                color: theme.color['brand.primary'],
              }}
            >
              {t('overview.process.viewAll')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View style={{ marginTop: theme.spacing['3'] }}>
        <SegmentedControl
          onChange={(value) => onChangeSort(value === 'memory' ? 'memory' : 'cpu')}
          options={[
            { label: t('overview.process.sortCpu'), value: 'cpu' },
            { label: t('overview.process.sortMemory'), value: 'memory' },
          ]}
          testID="process-sort"
          value={sort}
        />
      </View>

      <View style={{ marginTop: theme.spacing['3'] }}>
        <View style={{ flexDirection: 'row', paddingBottom: theme.spacing['2'] }}>
          <ColumnHeader flex={1} label={t('overview.process.columns.process')} />
          <ColumnHeader align="right" label={t('overview.process.columns.cpu')} width="20%" />
          <ColumnHeader align="right" label={t('overview.process.columns.memory')} width="26%" />
        </View>
        {visible.length === 0 ? (
          <Text
            style={{
              ...textStyle(theme, 'caption'),
              color: theme.color['text.muted'],
              paddingVertical: theme.spacing['3'],
              textAlign: 'center',
            }}
          >
            {t('overview.process.empty')}
          </Text>
        ) : (
          visible.map((row) => (
            <View
              key={`${row.pid}-${row.name}`}
              style={{
                alignItems: 'center',
                borderTopColor: theme.color['border.hairline'],
                borderTopWidth: theme.borderWidth.hairline,
                flexDirection: 'row',
                paddingVertical: theme.spacing['2'],
              }}
            >
              <View style={{ flex: 1, paddingRight: theme.spacing['2'] }}>
                <Text
                  numberOfLines={1}
                  style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['text.primary'] }}
                >
                  {row.name}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}
                >
                  {t('overview.process.pid', { pid: row.pid })}
                </Text>
              </View>
              <Text
                style={{
                  ...textStyle(theme, 'bodyMedium'),
                  color: theme.color['text.primary'],
                  fontVariant: ['tabular-nums'],
                  textAlign: 'right',
                  width: '20%',
                }}
              >
                {`${row.cpuPercent.toFixed(1)}%`}
              </Text>
              <Text
                style={{
                  ...textStyle(theme, 'bodyMedium'),
                  color: theme.color['text.primary'],
                  fontVariant: ['tabular-nums'],
                  textAlign: 'right',
                  width: '26%',
                }}
              >
                {`${row.memMB.toFixed(1)} MB`}
              </Text>
            </View>
          ))
        )}
      </View>
    </Card>
  );
}

function ColumnHeader({
  label,
  align = 'left',
  width,
  flex,
}: {
  label: string;
  align?: 'left' | 'right';
  width?: DimensionValue;
  flex?: number;
}) {
  const theme = useAppTheme();

  return (
    <Text
      style={{
        ...textStyle(theme, 'caption'),
        color: theme.color['text.muted'],
        textAlign: align,
        ...(width != null ? { width } : {}),
        ...(flex != null ? { flex } : {}),
      }}
    >
      {label}
    </Text>
  );
}
